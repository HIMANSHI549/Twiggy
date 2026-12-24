import { describe, expect, it } from "vitest";
import {
  menuSchema,
  restaurantDetailSchema,
  restaurantListSchema,
  restaurantSearchSchema,
} from "@/lib/restaurant-schemas";

describe("restaurant API schemas", () => {
  it("parses backend restaurant list and pagination responses", () => {
    const result = restaurantListSchema.parse({
      data: [{
        id: "R001",
        name: "Test Restaurant",
        city: "Bengaluru",
        cuisine: "South Indian",
        description: "Test description",
        latitude: 12.97,
        longitude: 77.59,
        rating: 4.5,
        openHours: "09:00-22:00",
        isOpen: true,
        priceBand: 2,
        deliveryEta: null,
      }],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    expect(result.data[0]?.id).toBe("R001");
  });

  it("accepts optional restaurant detail timestamps", () => {
    expect(restaurantDetailSchema.parse({
      data: {
        id: "R001",
        name: "Test Restaurant",
        city: "Bengaluru",
        cuisine: "South Indian",
        description: "Test description",
        latitude: 12.97,
        longitude: 77.59,
        rating: 4.5,
        openHours: "09:00-22:00",
        isOpen: true,
        priceBand: 2,
      },
    }).data.id).toBe("R001");
  });

  it("parses menu vegan status and missing allergen information", () => {
    const result = menuSchema.parse({
      restaurant: { id: "R001", cuisine: "South Indian", isOpen: true },
      data: [{
        id: "D0001",
        restaurantId: "R001",
        name: "Test Dosa",
        vegType: "veg",
        jainFriendly: false,
        veganStatus: "UNKNOWN",
        spiceLevel: 1,
        allergens: [],
        price: 343,
        prepMinutes: 15,
        rating: 4.5,
        deliveryEta: null,
        orderable: true,
      }],
      pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
    });
    expect(result.data[0]?.veganStatus).toBe("UNKNOWN");
  });

  it("validates supported restaurant search fields", () => {
    expect(restaurantSearchSchema.parse({
      cuisine: "South Indian",
      diet: "vegan",
      maxPrice: "500",
      minRating: "4",
      isOpen: "true",
    })).toMatchObject({
      cuisine: "South Indian",
      diet: "vegan",
      maxPrice: 500,
      minRating: 4,
      isOpen: "true",
      page: 1,
      limit: 20,
    });
  });
});
