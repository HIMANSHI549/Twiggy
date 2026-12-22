import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { prisma } from "@twiggy/database";
import { createApp } from "../src/app.js";

const app = createApp();

afterAll(async () => {
  await prisma.$disconnect();
});

describe("restaurant and menu APIs", () => {
  it("searches restaurants with filters and pagination", async () => {
    const response = await request(app)
      .get("/api/restaurants")
      .query({
        city: "Bengaluru",
        cuisine: "South Indian",
        diet: "veg",
        minPrice: 200,
        maxPrice: 400,
        minRating: 4,
        available: true,
        page: 1,
        limit: 5,
      });
    expect(response.status).toBe(200);
    expect(response.body.data.length).toBeLessThanOrEqual(5);
    expect(response.body.pagination).toMatchObject({ page: 1, limit: 5 });
    expect(response.body.data.every((restaurant: { city: string; cuisine: string }) =>
      restaurant.city === "Bengaluru" && restaurant.cuisine === "South Indian",
    )).toBe(true);
    expect(response.body.data.every((restaurant: { rating: number; isOpen: boolean }) =>
      restaurant.rating >= 4 && restaurant.isOpen,
    )).toBe(true);

    const closedOnly = await request(app).get("/api/restaurants").query({ isOpen: false });
    expect(closedOnly.status).toBe(200);
    expect(closedOnly.body.pagination.total).toBe(9);
    expect(closedOnly.body.data.every((restaurant: { isOpen: boolean }) => !restaurant.isOpen)).toBe(true);
  });

  it("retrieves a restaurant and its paginated menu", async () => {
    const restaurant = await request(app).get("/api/restaurants/R001");
    expect(restaurant.status).toBe(200);
    expect(restaurant.body.data.id).toBe("R001");

    const menu = await request(app).get("/api/restaurants/R001/menu").query({ diet: "veg", limit: 4 });
    expect(menu.status).toBe(200);
    expect(menu.body.data.length).toBeLessThanOrEqual(4);
    expect(menu.body.data.every((dish: { vegType: string }) => dish.vegType === "veg")).toBe(true);
    expect(menu.body.pagination.total).toBeGreaterThan(0);
  });

  it("computes ETA from preparation time and coordinates", async () => {
    const response = await request(app).get("/api/restaurants/R001/menu").query({
      diet: "veg",
      latitude: 13.04221,
      longitude: 77.61355,
      limit: 1,
    });
    expect(response.status).toBe(200);
    expect(response.body.data[0].deliveryEta).toMatchObject({
      preparationMinutes: response.body.data[0].prepMinutes,
      distanceKm: 0,
      travelMinutes: 0,
      totalMinutes: response.body.data[0].prepMinutes,
    });
  });

  it("rejects malformed filters, unpaired coordinates, and unknown restaurant IDs", async () => {
    expect((await request(app).get("/api/restaurants").query({ page: 0 })).status).toBe(400);
    expect((await request(app).get("/api/restaurants").query({ latitude: 12 })).status).toBe(400);
    expect((await request(app).get("/api/restaurants/unknown")).status).toBe(400);
    expect((await request(app).get("/api/restaurants/R999")).status).toBe(404);
  });
});
