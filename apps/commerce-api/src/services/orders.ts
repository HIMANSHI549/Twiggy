import { randomUUID } from "node:crypto";
import { OrderStatus, Prisma, prisma } from "@twiggy/database";
import {
  assertBudget,
  assertCartMatchesSnapshot,
  assertDishAllowed,
  type GuardrailProfile,
} from "@twiggy/guardrails";
import { z } from "zod";
import { HttpError } from "../errors.js";
import { getCartForOrder } from "./cart.js";
import { getGroupOrderForCheckout } from "./group-orders.js";
import { calculateDeliveryEta } from "./delivery-eta.js";

const confirmationLifetimeMs = 10 * 60 * 1000;
const highValueThreshold = 2000;

const snapshotSchema = z.object({
  restaurantId: z.string(),
  restaurantName: z.string(),
  deliveryAddress: z.string().min(1),
  subtotal: z.number().int().nonnegative(),
  deliveryFee: z.literal(0),
  total: z.number().int().nonnegative(),
  requiresAdditionalConfirmation: z.boolean(),
  additionalConfirmationAt: z.string().datetime().nullable(),
  group: z.object({
    id: z.string(),
    contributions: z.array(z.object({ ownerUserId: z.string(), dishId: z.string(), quantity: z.number().int().positive() })),
  }).optional(),
  items: z.array(z.object({
    dishId: z.string(),
    name: z.string(),
    quantity: z.number().int().positive(),
    unitPrice: z.number().int().nonnegative(),
    lineTotal: z.number().int().nonnegative(),
  })).min(1),
}).superRefine((snapshot, context) => {
  if (snapshot.requiresAdditionalConfirmation !== (snapshot.total > highValueThreshold)) {
    context.addIssue({
      code: "custom",
      message: "High-value confirmation metadata does not match the order total.",
    });
  }
  if (!snapshot.requiresAdditionalConfirmation && snapshot.additionalConfirmationAt !== null) {
    context.addIssue({
      code: "custom",
      message: "An additional confirmation timestamp is not valid for this order total.",
    });
  }
});

type OrderSnapshot = z.infer<typeof snapshotSchema>;

export async function previewOrder(userId: string, groupOrderId?: string) {
  return prisma.$transaction(async (tx) => {
    const checkout = groupOrderId
      ? await getGroupOrderForCheckout(tx, userId, groupOrderId)
      : await getCartForOrder(tx, userId);
    const { cart, profile, restaurant, subtotal } = checkout;
    const deliveryAddress = profile.deliveryAddress ?? profile.city;
    if (!deliveryAddress) {
      throw new HttpError(
        409,
        "DELIVERY_ADDRESS_REQUIRED",
        "Add a delivery address or city to your profile before previewing an order.",
      );
    }

    const items = cart.items.map((item) => ({
      dishId: item.dishId,
      name: item.dish.name,
      quantity: item.quantity,
      unitPrice: item.dish.price,
      lineTotal: item.dish.price * item.quantity,
    }));
    const snapshot: OrderSnapshot = {
      ...("group" in checkout ? { group: checkout.group } : {}),
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      deliveryAddress,
      subtotal,
      deliveryFee: 0,
      total: subtotal,
      requiresAdditionalConfirmation: subtotal > highValueThreshold,
      additionalConfirmationAt: null,
      items,
    };
    const confirmationId = randomUUID();
    const expiresAt = new Date(Date.now() + confirmationLifetimeMs);
    await tx.orderConfirmation.create({
      data: {
        id: confirmationId,
        userId,
        snapshot: snapshot as Prisma.InputJsonValue,
        expiresAt,
      },
    });

    const destination =
      profile.latitude !== null &&
      profile.longitude !== null
        ? { latitude: profile.latitude, longitude: profile.longitude }
        : undefined;
    const prepMinutes = Math.max(...cart.items.map((item) => item.dish.prepMinutes));
    const eta = destination
      ? calculateDeliveryEta(
          { latitude: restaurant.latitude, longitude: restaurant.longitude },
          destination,
          prepMinutes,
        )
      : null;

    return {
      confirmationId,
      expiresAt,
      restaurant: { id: restaurant.id, name: restaurant.name },
      items,
      subtotal,
      deliveryFee: 0,
      total: subtotal,
      deliveryAddress,
      deliveryEta: eta,
      requiresAdditionalConfirmation: subtotal > highValueThreshold,
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

export async function confirmHighValueOrder(userId: string, confirmationId: string) {
  return prisma.$transaction(async (tx) => {
    const confirmation = await tx.orderConfirmation.findUnique({
      where: { id: confirmationId },
    });
    if (!confirmation || confirmation.userId !== userId) {
      throw new HttpError(404, "CONFIRMATION_NOT_FOUND", "Order confirmation was not found.");
    }
    if (confirmation.usedAt) {
      throw new HttpError(409, "CONFIRMATION_ALREADY_USED", "This order confirmation has already been used.");
    }
    if (confirmation.expiresAt <= new Date()) {
      throw new HttpError(409, "CONFIRMATION_EXPIRED", "This order confirmation has expired. Preview again.");
    }
    const parsedSnapshot = snapshotSchema.safeParse(confirmation.snapshot);
    if (!parsedSnapshot.success) {
      throw new HttpError(409, "ORDER_SNAPSHOT_INVALID", "The stored order preview is invalid.");
    }
    if (!parsedSnapshot.data.requiresAdditionalConfirmation) {
      throw new HttpError(409, "ADDITIONAL_CONFIRMATION_NOT_REQUIRED", "This order does not require a second confirmation.");
    }

    const confirmedAt = new Date();
    const snapshot = {
      ...parsedSnapshot.data,
      additionalConfirmationAt: confirmedAt.toISOString(),
    };
    const updated = await tx.orderConfirmation.updateMany({
      where: {
        id: confirmationId,
        userId,
        usedAt: null,
        expiresAt: { gt: confirmedAt },
      },
      data: { snapshot: snapshot as Prisma.InputJsonValue },
    });
    if (updated.count !== 1) {
      throw new HttpError(409, "CONFIRMATION_NO_LONGER_VALID", "The order confirmation is no longer valid.");
    }
    return { confirmationId, additionalConfirmationConfirmed: true, confirmedAt };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
}

function assertSnapshotMatches(
  snapshot: OrderSnapshot,
  dishes: Array<{
    id: string;
    name: string;
    price: number;
    restaurantId: string;
    vegType: string;
    jainFriendly: boolean;
    veganStatus: "VERIFIED_VEGAN" | "VERIFIED_NON_VEGAN" | "UNKNOWN";
    allergens: string[];
    restaurant: { id: string; isOpen: boolean };
  }>,
  profile: GuardrailProfile | null,
) {
  const dishesById = new Map(dishes.map((dish) => [dish.id, dish]));
  let currentSubtotal = 0;
  for (const item of snapshot.items) {
    const dish = dishesById.get(item.dishId);
    if (!dish) {
      throw new HttpError(409, "DISH_UNAVAILABLE", "A dish in the preview is no longer available.");
    }
    if (dish.restaurantId !== snapshot.restaurantId) {
      throw new HttpError(409, "ORDER_SNAPSHOT_STALE", "The restaurant for a previewed dish changed.");
    }
    if (dish.name !== item.name || dish.price !== item.unitPrice) {
      throw new HttpError(409, "ORDER_SNAPSHOT_STALE", "Menu prices or details changed. Preview the order again.");
    }
    if (profile) assertDishAllowed(profile, dish, dish.restaurant);
    currentSubtotal += dish.price * item.quantity;
  }
  if (profile) assertBudget(profile, currentSubtotal);
  if (
    snapshot.subtotal !== currentSubtotal ||
    snapshot.total !== currentSubtotal + snapshot.deliveryFee ||
    snapshot.items.some((item) => item.lineTotal !== item.quantity * item.unitPrice)
  ) {
    throw new HttpError(409, "ORDER_SNAPSHOT_INVALID", "The order preview is no longer valid.");
  }
}

function isSerializationConflict(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
}

export async function placeOrder(userId: string, confirmationId: string) {
  try {
    return await prisma.$transaction(async (tx) => {
      const confirmation = await tx.orderConfirmation.findUnique({
        where: { id: confirmationId },
      });
      if (!confirmation || confirmation.userId !== userId) {
        throw new HttpError(404, "CONFIRMATION_NOT_FOUND", "Order confirmation was not found.");
      }
      if (confirmation.usedAt) {
        throw new HttpError(409, "CONFIRMATION_ALREADY_USED", "This order confirmation has already been used.");
      }
      if (confirmation.expiresAt <= new Date()) {
        throw new HttpError(409, "CONFIRMATION_EXPIRED", "This order confirmation has expired. Preview again.");
      }

      const snapshot = snapshotSchema.safeParse(confirmation.snapshot);
      if (!snapshot.success) {
        throw new HttpError(409, "ORDER_SNAPSHOT_INVALID", "The stored order preview is invalid.");
      }
      if (
        snapshot.data.requiresAdditionalConfirmation &&
        snapshot.data.additionalConfirmationAt === null
      ) {
        throw new HttpError(
          409,
          "ADDITIONAL_CONFIRMATION_REQUIRED",
          "Orders over ₹2,000 require a separate confirmation before placement.",
        );
      }

      const [profileRow, dishes, cart] = await Promise.all([
        tx.userProfile.findUnique({ where: { userId } }),
        tx.dish.findMany({
          where: { id: { in: snapshot.data.items.map((item) => item.dishId) } },
          include: { restaurant: { select: { id: true, isOpen: true } } },
        }),
        tx.cart.findUnique({
          where: { userId },
          include: { items: true },
        }),
      ]);
      if (!profileRow) throw new HttpError(409, "PROFILE_REQUIRED", "Complete a dietary profile before ordering.");
      const profile: GuardrailProfile = {
        diet: profileRow.diet,
        allergens: profileRow.allergens,
        defaultBudget: profileRow.defaultBudget,
      };
      if (snapshot.data.group) {
        const group = await getGroupOrderForCheckout(tx, userId, snapshot.data.group.id);
        if (group.group.contributions.length !== snapshot.data.group.contributions.length || group.group.contributions.some((item, index) => { const saved = snapshot.data.group!.contributions[index]; return item.ownerUserId !== saved.ownerUserId || item.dishId !== saved.dishId || item.quantity !== saved.quantity; })) {
          throw new HttpError(409, "GROUP_CHANGED", "The shared cart changed. Preview it again.");
        }
        assertCartMatchesSnapshot(snapshot.data.items, group.cart.items);
        assertSnapshotMatches(snapshot.data, dishes, null);
      } else {
        assertCartMatchesSnapshot(snapshot.data.items, cart?.items ?? []);
        assertSnapshotMatches(snapshot.data, dishes, profile);
      }

      const claimed = await tx.orderConfirmation.updateMany({
        where: {
          id: confirmationId,
          userId,
          usedAt: null,
          expiresAt: { gt: new Date() },
        },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new HttpError(409, "CONFIRMATION_ALREADY_USED", "This order confirmation is no longer usable.");
      }

      const order = await tx.order.create({
        data: {
          userId,
          restaurantId: snapshot.data.restaurantId,
          status: OrderStatus.PLACED,
          subtotal: snapshot.data.subtotal,
          deliveryFee: snapshot.data.deliveryFee,
          total: snapshot.data.total,
          deliveryAddress: snapshot.data.deliveryAddress,
          confirmationId,
          items: {
            create: snapshot.data.items.map((item) => ({
              dishId: item.dishId,
              name: item.name,
              quantity: item.quantity,
              unitPrice: item.unitPrice,
            })),
          },
        },
        include: { items: true, restaurant: { select: { id: true, name: true } } },
      });

      if (snapshot.data.group) {
        await tx.groupOrder.update({ where: { id: snapshot.data.group.id }, data: { status: "PLACED" } });
      }
      if (
        !snapshot.data.group && cart &&
        cart.items.length === snapshot.data.items.length &&
        snapshot.data.items.every((item) =>
          cart.items.some((cartItem) => cartItem.dishId === item.dishId && cartItem.quantity === item.quantity),
        )
      ) {
        await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
      }
      return order;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (isSerializationConflict(error)) {
      throw new HttpError(409, "CONFIRMATION_ALREADY_USED", "The order confirmation was used by another request.");
    }
    throw error;
  }
}

export async function listOrders(userId: string, page: number, limit: number) {
  const [data, total] = await Promise.all([
    prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      include: { restaurant: { select: { id: true, name: true } }, items: true },
    }),
    prisma.order.count({ where: { userId } }),
  ]);
  return {
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

export async function getOrder(userId: string, orderId: string) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, userId },
    include: { restaurant: { select: { id: true, name: true } }, items: true },
  });
  if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "Order was not found.");
  return order;
}

export async function cancelOrder(userId: string, orderId: string) {
  const result = await prisma.order.updateMany({
    where: {
      id: orderId,
      userId,
      status: { in: [OrderStatus.PLACED, OrderStatus.ACCEPTED] },
    },
    data: { status: OrderStatus.CANCELLED },
  });
  if (result.count === 0) {
    const order = await prisma.order.findFirst({ where: { id: orderId, userId } });
    if (!order) throw new HttpError(404, "ORDER_NOT_FOUND", "Order was not found.");
    throw new HttpError(409, "ORDER_CANNOT_BE_CANCELLED", "The order can no longer be cancelled.");
  }
  return getOrder(userId, orderId);
}
