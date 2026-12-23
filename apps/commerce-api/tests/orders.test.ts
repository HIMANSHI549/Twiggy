import { afterEach, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "@twiggy/database";
import { createApp } from "../src/app.js";
import { advanceOrderStatus } from "../src/services/order-simulator.js";

const app = createApp();
const userIds: string[] = [];

async function createUser() {
  const response = await request(app).post("/api/auth/register").send({
    email: `orders-${crypto.randomUUID()}@example.test`,
    password: "A-strong-password-123",
    name: "Order User",
    diet: "veg",
    allergens: [],
    city: "Bengaluru",
    deliveryAddress: "1 Test Road, Bengaluru",
    latitude: 12.9716,
    longitude: 77.5946,
  });
  userIds.push(response.body.user.id);
  return {
    userId: response.body.user.id as string,
    token: response.body.token as string,
  };
}

function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function createPreview(token: string) {
  const add = await request(app)
    .post("/api/cart/items")
    .set(auth(token))
    .send({ dishId: "D0001", quantity: 1 });
  expect(add.status).toBe(201);
  const preview = await request(app).post("/api/orders/preview").set(auth(token)).send();
  expect(preview.status).toBe(201);
  return preview.body.data as { confirmationId: string; total: number; expiresAt: string };
}

afterEach(async () => {
  if (userIds.length) {
    await prisma.user.deleteMany({ where: { id: { in: userIds.splice(0) } } });
  }
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("order preview, confirmation, placement and tracking", () => {
  it("previews the exact cart and places only with its confirmation ID", async () => {
    const user = await createUser();
    const preview = await createPreview(user.token);
    expect(preview).toMatchObject({
      total: 343,
      subtotal: 343,
      deliveryFee: 0,
      requiresAdditionalConfirmation: false,
    });
    expect(new Date(preview.expiresAt).getTime()).toBeGreaterThan(Date.now());

    const response = await request(app)
      .post("/api/orders")
      .set(auth(user.token))
      .send({ confirmationId: preview.confirmationId });
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({
      userId: user.userId,
      status: "PLACED",
      total: 343,
      confirmationId: preview.confirmationId,
    });
    expect(response.body.data.items).toHaveLength(1);

    const cart = await request(app).get("/api/cart").set(auth(user.token));
    expect(cart.body.data.items).toHaveLength(0);
  });

  it("rejects malformed, unknown, expired and other-user confirmation IDs", async () => {
    const first = await createUser();
    const second = await createUser();
    const preview = await createPreview(first.token);

    expect((await request(app)
      .post("/api/orders")
      .set(auth(first.token))
      .send({ confirmationId: "not-a-uuid" })).status).toBe(400);

    expect((await request(app)
      .post("/api/orders")
      .set(auth(first.token))
      .send({ confirmationId: crypto.randomUUID() })).status).toBe(404);

    const foreign = await request(app)
      .post("/api/orders")
      .set(auth(second.token))
      .send({ confirmationId: preview.confirmationId });
    expect(foreign.status).toBe(404);

    await prisma.orderConfirmation.update({
      where: { id: preview.confirmationId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await request(app)
      .post("/api/orders")
      .set(auth(first.token))
      .send({ confirmationId: preview.confirmationId });
    expect(expired.status).toBe(409);
    expect(expired.body.error.code).toBe("CONFIRMATION_EXPIRED");
  });

  it("prevents confirmation reuse and duplicate concurrent placement", async () => {
    const user = await createUser();
    const preview = await createPreview(user.token);
    const attempts = await Promise.all([
      request(app).post("/api/orders").set(auth(user.token)).send({ confirmationId: preview.confirmationId }),
      request(app).post("/api/orders").set(auth(user.token)).send({ confirmationId: preview.confirmationId }),
    ]);
    expect(attempts.map((response) => response.status).sort()).toEqual([201, 409]);

    const reused = await request(app)
      .post("/api/orders")
      .set(auth(user.token))
      .send({ confirmationId: preview.confirmationId });
    expect(reused.status).toBe(409);
  });

  it("tracks only the owner’s order and advances statuses in deterministic steps", async () => {
    const owner = await createUser();
    const other = await createUser();
    const preview = await createPreview(owner.token);
    const placed = await request(app)
      .post("/api/orders")
      .set(auth(owner.token))
      .send({ confirmationId: preview.confirmationId });
    const orderId = placed.body.data.id as string;

    expect((await request(app).get(`/api/orders/${orderId}/track`).set(auth(other.token))).status).toBe(404);
    expect((await request(app).get(`/api/orders/${orderId}/track`).set(auth(owner.token))).body.data.status).toBe("PLACED");
    const expected = ["ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
    for (const status of expected) {
      expect((await advanceOrderStatus(orderId))?.status).toBe(status);
    }
    expect((await advanceOrderStatus(orderId))?.status).toBe("DELIVERED");
  });

  it("cancels placed orders and rejects cancellation after preparation starts", async () => {
    const cancellable = await createUser();
    const firstPreview = await createPreview(cancellable.token);
    const firstOrder = await request(app)
      .post("/api/orders")
      .set(auth(cancellable.token))
      .send({ confirmationId: firstPreview.confirmationId });
    const cancelled = await request(app)
      .delete(`/api/orders/${firstOrder.body.data.id}`)
      .set(auth(cancellable.token));
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe("CANCELLED");

    const underway = await createUser();
    const secondPreview = await createPreview(underway.token);
    const secondOrder = await request(app)
      .post("/api/orders")
      .set(auth(underway.token))
      .send({ confirmationId: secondPreview.confirmationId });
    await advanceOrderStatus(secondOrder.body.data.id);
    await advanceOrderStatus(secondOrder.body.data.id);
    const rejected = await request(app)
      .delete(`/api/orders/${secondOrder.body.data.id}`)
      .set(auth(underway.token));
    expect(rejected.status).toBe(409);
  });

  it("revalidates the budget at preview time", async () => {
    const user = await createUser();
    await request(app).post("/api/cart/items").set(auth(user.token)).send({ dishId: "D0001" });
    await request(app)
      .patch("/api/profile")
      .set(auth(user.token))
      .send({ defaultBudget: 300 });
    const preview = await request(app).post("/api/orders/preview").set(auth(user.token)).send();
    expect(preview.status).toBe(409);
    expect(preview.body.error.code).toBe("BUDGET_EXCEEDED");
  });

  it("invalidates a preview when cart quantity or contents change", async () => {
    const user = await createUser();
    const preview = await createPreview(user.token);

    await request(app)
      .patch("/api/cart/items/D0001")
      .set(auth(user.token))
      .send({ quantity: 2 });
    const quantityChange = await request(app)
      .post("/api/orders")
      .set(auth(user.token))
      .send({ confirmationId: preview.confirmationId });
    expect(quantityChange.status).toBe(409);
    expect(quantityChange.body.error.code).toBe("CART_CHANGED_AFTER_PREVIEW");

    const newPreview = await createPreview(user.token);
    await request(app)
      .delete("/api/cart/items/D0001")
      .set(auth(user.token));
    const replacementDish = await prisma.dish.findFirst({
      where: { restaurantId: "R001", id: { not: "D0001" } },
      select: { id: true },
    });
    expect(replacementDish).not.toBeNull();
    await request(app)
      .post("/api/cart/items")
      .set(auth(user.token))
      .send({ dishId: replacementDish!.id });
    const dishChange = await request(app)
      .post("/api/orders")
      .set(auth(user.token))
      .send({ confirmationId: newPreview.confirmationId });
    expect(dishChange.status).toBe(409);
    expect(dishChange.body.error.code).toBe("CART_CHANGED_AFTER_PREVIEW");
  });

  it("rejects a preview after dish price or restaurant changes", async () => {
    const priceUser = await createUser();
    const pricePreview = await createPreview(priceUser.token);
    const originalDish = await prisma.dish.findUniqueOrThrow({
      where: { id: "D0001" },
      select: { price: true, restaurantId: true },
    });

    it("rejects a preview when the restaurant closes before placement", async () => {
      const user = await createUser();
      const preview = await createPreview(user.token);
      const restaurant = await prisma.restaurant.findUniqueOrThrow({
        where: { id: "R001" },
        select: { isOpen: true },
      });
      try {
        await prisma.restaurant.update({
          where: { id: "R001" },
          data: { isOpen: false },
        });
        const closed = await request(app)
          .post("/api/orders")
          .set(auth(user.token))
          .send({ confirmationId: preview.confirmationId });
        expect(closed.status).toBe(409);
        expect(closed.body.error.code).toBe("RESTAURANT_CLOSED");
      } finally {
        await prisma.restaurant.update({
          where: { id: "R001" },
          data: { isOpen: restaurant.isOpen },
        });
      }
    });
    try {
      await prisma.dish.update({
        where: { id: "D0001" },
        data: { price: { increment: 1 } },
      });
      const priceChange = await request(app)
        .post("/api/orders")
        .set(auth(priceUser.token))
        .send({ confirmationId: pricePreview.confirmationId });
      expect(priceChange.status).toBe(409);
      expect(priceChange.body.error.code).toBe("ORDER_SNAPSHOT_STALE");
    } finally {
      await prisma.dish.update({
        where: { id: "D0001" },
        data: { price: originalDish.price },
      });
    }

    const restaurantUser = await createUser();
    const restaurantPreview = await createPreview(restaurantUser.token);
    const otherRestaurant = await prisma.restaurant.findFirst({
      where: { id: { not: "R001" } },
      select: { id: true },
    });
    expect(otherRestaurant).not.toBeNull();
    try {
      await prisma.dish.update({
        where: { id: "D0001" },
        data: { restaurantId: otherRestaurant!.id },
      });
      const restaurantChange = await request(app)
        .post("/api/orders")
        .set(auth(restaurantUser.token))
        .send({ confirmationId: restaurantPreview.confirmationId });
      expect(restaurantChange.status).toBe(409);
      expect(restaurantChange.body.error.code).toBe("ORDER_SNAPSHOT_STALE");
    } finally {
      await prisma.dish.update({
        where: { id: "D0001" },
        data: { restaurantId: originalDish.restaurantId },
      });
    }
  });

  it("requires a separate confirmation before placing orders over ₹2,000", async () => {
    const user = await createUser();
    const expensiveDish = await prisma.dish.findFirst({
      where: {
        price: { gte: 667 },
        vegType: "veg",
        restaurant: { isOpen: true },
      },
      orderBy: { price: "asc" },
      select: { id: true, price: true },
    });
    expect(expensiveDish).not.toBeNull();
    const added = await request(app)
      .post("/api/cart/items")
      .set(auth(user.token))
      .send({ dishId: expensiveDish!.id, quantity: 3 });
    expect(added.status).toBe(201);
    const preview = await request(app).post("/api/orders/preview").set(auth(user.token)).send();
    expect(preview.status).toBe(201);
    expect(preview.body.data.requiresAdditionalConfirmation).toBe(true);

    const premature = await request(app)
      .post("/api/orders")
      .set(auth(user.token))
      .send({ confirmationId: preview.body.data.confirmationId });
    expect(premature.status).toBe(409);
    expect(premature.body.error.code).toBe("ADDITIONAL_CONFIRMATION_REQUIRED");

    const confirmation = await request(app)
      .post("/api/orders/confirm-high-value")
      .set(auth(user.token))
      .send({ confirmationId: preview.body.data.confirmationId });
    expect(confirmation.status).toBe(200);
    const placed = await request(app)
      .post("/api/orders")
      .set(auth(user.token))
      .send({ confirmationId: preview.body.data.confirmationId });
    expect(placed.status).toBe(201);
  });
});
