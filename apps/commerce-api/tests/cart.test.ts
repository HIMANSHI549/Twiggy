import { afterEach, afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "@twiggy/database";
import { createApp } from "../src/app.js";

const app = createApp();
const userIds: string[] = [];

async function createUser(options: {
  diet?: string;
  allergens?: string[];
  defaultBudget?: number;
} = {}) {
  const response = await request(app).post("/api/auth/register").send({
    email: `cart-${crypto.randomUUID()}@example.test`,
    password: "A-strong-password-123",
    name: "Cart User",
    diet: options.diet ?? "veg",
    allergens: options.allergens ?? [],
    defaultBudget: options.defaultBudget,
  });
  userIds.push(response.body.user.id);
  return response.body.token as string;
}

function auth(token: string) {
  return { Authorization: `Bearer ${token}` };
}

afterEach(async () => {
  if (userIds.length) {
    await prisma.user.deleteMany({ where: { id: { in: userIds.splice(0) } } });
  }
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("cart APIs and backend guardrails", () => {
  it("adds, views, updates, removes and clears cart items with backend totals", async () => {
    const token = await createUser();
    const added = await request(app)
      .post("/api/cart/items")
      .set(auth(token))
      .send({ dishId: "D0001", quantity: 2 });
    expect(added.status).toBe(201);
    expect(added.body.data.subtotal).toBe(686);
    expect(added.body.data.total).toBe(686);

    const updated = await request(app)
      .patch("/api/cart/items/D0001")
      .set(auth(token))
      .send({ quantity: 3 });
    expect(updated.status).toBe(200);
    expect(updated.body.data.items[0].quantity).toBe(3);
    expect(updated.body.data.subtotal).toBe(1029);

    const removed = await request(app).delete("/api/cart/items/D0001").set(auth(token));
    expect(removed.status).toBe(200);
    expect(removed.body.data.items).toHaveLength(0);

    await request(app).post("/api/cart/items").set(auth(token)).send({ dishId: "D0001" });
    const cleared = await request(app).delete("/api/cart").set(auth(token));
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.items).toHaveLength(0);
  });

  it("isolates each user's cart and requires authentication", async () => {
    const firstToken = await createUser();
    const secondToken = await createUser();
    await request(app).post("/api/cart/items").set(auth(firstToken)).send({ dishId: "D0001" });

    const secondCart = await request(app).get("/api/cart").set(auth(secondToken));
    expect(secondCart.status).toBe(200);
    expect(secondCart.body.data.items).toHaveLength(0);
    expect((await request(app).get("/api/cart")).status).toBe(401);
  });

  it("rejects unknown dishes, incompatible diets, allergens and missing allergen data", async () => {
    const vegetarianToken = await createUser({ diet: "veg" });
    expect((await request(app)
      .post("/api/cart/items")
      .set(auth(vegetarianToken))
      .send({ dishId: "D0002" })).status).toBe(409);
    expect((await request(app)
      .post("/api/cart/items")
      .set(auth(vegetarianToken))
      .send({ dishId: "D9999" })).status).toBe(404);

    const peanutDish = await prisma.dish.findFirst({
      where: { allergens: { has: "peanut" }, restaurant: { isOpen: true } },
      select: { id: true },
    });

    expect(peanutDish).not.toBeNull();
    const peanutToken = await createUser({ allergens: ["peanuts"] });
    expect((await request(app)
      .post("/api/cart/items")
      .set(auth(peanutToken))
      .send({ dishId: peanutDish!.id })).status).toBe(409);

    const unknownAllergenDish = await prisma.dish.findFirst({
      where: {
        allergens: { isEmpty: true },
        vegType: "veg",
        restaurant: { isOpen: true },
      },
      select: { id: true },
    });
    expect(unknownAllergenDish).not.toBeNull();
    expect((await request(app)
      .post("/api/cart/items")
      .set(auth(peanutToken))
      .send({ dishId: unknownAllergenDish!.id })).body.error.code).toBe("ALLERGEN_INFORMATION_MISSING");
  });

  it("conservatively rejects vegan users when vegan safety is unknown", async () => {
    const veganToken = await createUser({ diet: "vegan" });
    const result = await request(app)
      .post("/api/cart/items")
      .set(auth(veganToken))
      .send({ dishId: "D0001" });
    expect(result.status).toBe(409);
    expect(result.body.error.code).toBe("VEGAN_INFORMATION_UNVERIFIED");
  });

  it("enforces budget, restaurant availability, restaurant consistency and valid quantities", async () => {
    const budgetToken = await createUser({ defaultBudget: 300 });
    const budgetResult = await request(app)
      .post("/api/cart/items")
      .set(auth(budgetToken))
      .send({ dishId: "D0001" });
    expect(budgetResult.status).toBe(409);
    expect(budgetResult.body.error.code).toBe("BUDGET_EXCEEDED");

    const closedDish = await prisma.dish.findFirst({
      where: { restaurant: { isOpen: false } },
      select: { id: true },
    });
    expect(closedDish).not.toBeNull();
    const token = await createUser();
    const closedResult = await request(app)
      .post("/api/cart/items")
      .set(auth(token))
      .send({ dishId: closedDish!.id });
    expect(closedResult.status).toBe(409);
    expect(closedResult.body.error.code).toBe("RESTAURANT_CLOSED");

    const anotherRestaurantDish = await prisma.dish.findFirst({
      where: { restaurantId: { not: "R001" }, restaurant: { isOpen: true } },
      select: { id: true },
    });
    await request(app).post("/api/cart/items").set(auth(token)).send({ dishId: "D0001" });
    const mismatch = await request(app)
      .post("/api/cart/items")
      .set(auth(token))
      .send({ dishId: anotherRestaurantDish!.id });
    expect(mismatch.status).toBe(409);

    const invalidQuantity = await request(app)
      .post("/api/cart/items")
      .set(auth(token))
      .send({ dishId: "D0001", quantity: 0 });
    expect(invalidQuantity.status).toBe(400);
  });
});
