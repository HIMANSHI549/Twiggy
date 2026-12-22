import { Prisma, prisma } from "@twiggy/database";
import {
  assertBudget,
  assertDishAllowed,
  GuardrailError,
  type GuardrailProfile,
} from "@twiggy/guardrails";
import { HttpError } from "../errors.js";

const cartInclude = {
  items: {
    orderBy: { id: "asc" as const },
    include: {
      dish: {
        include: {
          restaurant: {
            select: { id: true, name: true, city: true, isOpen: true },
          },
        },
      },
    },
  },
};

export async function getCart(userId: string) {
  const cart = await prisma.cart.upsert({
    where: { userId },
    create: { userId },
    update: {},
    include: cartInclude,
  });
  const subtotal = cart.items.reduce((sum, item) => sum + item.dish.price * item.quantity, 0);
  const profile = await prisma.userProfile.findUnique({ where: { userId } });
  const validationWarnings: Array<{ dishId?: string; code: string; message: string }> = [];
  if (profile) {
    for (const item of cart.items) {
      try {
        assertDishAllowed(
          {
            diet: profile.diet,
            allergens: profile.allergens,
            defaultBudget: profile.defaultBudget,
          },
          item.dish,
          item.dish.restaurant,
        );
      } catch (error) {
        if (!(error instanceof GuardrailError)) throw error;
        validationWarnings.push({
          dishId: item.dishId,
          code: error.code,
          message: error.message,
        });
      }
    }
    try {
      assertBudget(
        { defaultBudget: profile.defaultBudget },
        subtotal,
      );
    } catch (error) {
      if (!(error instanceof GuardrailError)) throw error;
      validationWarnings.push({
        code: error.code,
        message: error.message,
      });
    }
  }
  return {
    id: cart.id,
    items: cart.items.map((item) => ({
      id: item.id,
      dishId: item.dishId,
      name: item.dish.name,
      quantity: item.quantity,
      unitPrice: item.dish.price,
      lineTotal: item.dish.price * item.quantity,
      restaurant: item.dish.restaurant,
      allergens: item.dish.allergens,
    })),
    subtotal,
    deliveryFee: 0,
    total: subtotal,
    validationWarnings,
  };
}

async function getProfile(
  tx: Prisma.TransactionClient,
  userId: string,
): Promise<
  GuardrailProfile & {
    deliveryAddress: string | null;
    city: string | null;
    latitude: number | null;
    longitude: number | null;
  }
> {
  const profile = await tx.userProfile.findUnique({
    where: { userId },
    select: {
      diet: true,
      allergens: true,
      defaultBudget: true,
      deliveryAddress: true,
      city: true,
      latitude: true,
      longitude: true,
    },
  });
  if (!profile) throw new HttpError(409, "PROFILE_REQUIRED", "Complete a dietary profile before ordering.");
  return {
    diet: profile.diet,
    allergens: profile.allergens,
    defaultBudget: profile.defaultBudget,
    deliveryAddress: profile.deliveryAddress,
    city: profile.city,
    latitude: profile.latitude,
    longitude: profile.longitude,
  };
}

export async function addCartItem(userId: string, dishId: string, quantity: number) {
  await prisma.$transaction(async (tx) => {
    const profile = await getProfile(tx, userId);
    const dish = await tx.dish.findUnique({
      where: { id: dishId },
      include: { restaurant: { select: { id: true, isOpen: true } } },
    });
    if (!dish) throw new HttpError(404, "DISH_NOT_FOUND", "Menu item was not found.");
    assertDishAllowed(profile, dish, dish.restaurant);

    const cart = await tx.cart.upsert({
      where: { userId },
      create: { userId },
      update: {},
      include: { items: { include: { dish: true } } },
    });
    if (cart.items.some((item) => item.dish.restaurantId !== dish.restaurantId)) {
      throw new HttpError(
        409,
        "CART_RESTAURANT_MISMATCH",
        "A cart can contain items from only one restaurant.",
      );
    }

    const existing = cart.items.find((item) => item.dishId === dishId);
    const nextQuantity = (existing?.quantity ?? 0) + quantity;
    if (nextQuantity > 99) {
      throw new HttpError(400, "INVALID_QUANTITY", "A dish quantity cannot exceed 99.");
    }
    const subtotal =
      cart.items.reduce((sum, item) => sum + item.dish.price * item.quantity, 0) +
      dish.price * quantity;
    assertBudget(profile, subtotal);

    if (existing) {
      await tx.cartItem.update({
        where: { id: existing.id },
        data: { quantity: nextQuantity },
      });
    } else {
      await tx.cartItem.create({
        data: { cartId: cart.id, dishId, quantity },
      });
    }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  return getCart(userId);
}

export async function updateCartItem(userId: string, dishId: string, quantity: number) {
  await prisma.$transaction(async (tx) => {
    const profile = await getProfile(tx, userId);
    const cart = await tx.cart.findUnique({
      where: { userId },
      include: { items: { include: { dish: { include: { restaurant: true } } } } },
    });
    const item = cart?.items.find((cartItem) => cartItem.dishId === dishId);
    if (!cart || !item) throw new HttpError(404, "CART_ITEM_NOT_FOUND", "Cart item was not found.");
    assertDishAllowed(profile, item.dish, item.dish.restaurant);
    const subtotal = cart.items.reduce(
      (sum, cartItem) =>
        sum + cartItem.dish.price * (cartItem.dishId === dishId ? quantity : cartItem.quantity),
      0,
    );
    assertBudget(profile, subtotal);
    await tx.cartItem.update({ where: { id: item.id }, data: { quantity } });
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

  return getCart(userId);
}

export async function removeCartItem(userId: string, dishId: string) {
  const cart = await prisma.cart.findUnique({ where: { userId } });
  if (!cart) throw new HttpError(404, "CART_ITEM_NOT_FOUND", "Cart item was not found.");
  const result = await prisma.cartItem.deleteMany({ where: { cartId: cart.id, dishId } });
  if (result.count === 0) throw new HttpError(404, "CART_ITEM_NOT_FOUND", "Cart item was not found.");
  return getCart(userId);
}

export async function clearCart(userId: string) {
  const cart = await prisma.cart.findUnique({ where: { userId } });
  if (cart) await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
  return getCart(userId);
}

export async function getCartForOrder(tx: Prisma.TransactionClient, userId: string) {
  const profile = await getProfile(tx, userId);
  const cart = await tx.cart.findUnique({
    where: { userId },
    include: {
      items: {
        include: {
          dish: {
            include: { restaurant: true },
          },
        },
      },
    },
  });
  if (!cart || cart.items.length === 0) {
    throw new HttpError(409, "CART_EMPTY", "Add at least one menu item before previewing an order.");
  }
  const restaurantIds = new Set(cart.items.map((item) => item.dish.restaurantId));
  if (restaurantIds.size !== 1) {
    throw new HttpError(409, "CART_RESTAURANT_MISMATCH", "All cart items must be from one restaurant.");
  }
  for (const item of cart.items) {
    assertDishAllowed(profile, item.dish, item.dish.restaurant);
  }
  const subtotal = cart.items.reduce((sum, item) => sum + item.dish.price * item.quantity, 0);
  assertBudget(profile, subtotal);
  return { cart, profile, restaurant: cart.items[0].dish.restaurant, subtotal };
}
