import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchRestaurant: vi.fn(),
  fetchMenu: vi.fn(),
}));

vi.mock("@/components/cart/cart-provider", () => ({
  useCart: () => ({
    addItem: vi.fn(),
    error: null,
  }),
}));

vi.mock("@/lib/restaurant-data", () => ({
  fetchRestaurant: mocks.fetchRestaurant,
  fetchMenu: mocks.fetchMenu,
}));

import RestaurantDetailsPage from "@/app/restaurants/[id]/page";

const restaurant = {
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
};

const menu = {
  restaurant: { id: "R001", cuisine: "South Indian", isOpen: true },
  data: [{
    id: "D0001",
    restaurantId: "R001",
    name: "Test Dosa",
    vegType: "veg",
    jainFriendly: false,
    veganStatus: "UNKNOWN" as const,
    spiceLevel: 1,
    allergens: [],
    price: 343,
    prepMinutes: 15,
    rating: 4.5,
    deliveryEta: null,
    orderable: true,
  }],
  pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
};

describe("RestaurantDetailsPage", () => {
  beforeEach(() => {
    mocks.fetchRestaurant.mockReset();
    mocks.fetchMenu.mockReset();
  });

  it("renders restaurant details and menu", async () => {
    mocks.fetchRestaurant.mockResolvedValue(restaurant);
    mocks.fetchMenu.mockResolvedValue(menu);
    render(await RestaurantDetailsPage({
      params: Promise.resolve({ id: "R001" }),
    }));
    expect(screen.getByText("Test Restaurant")).toBeInTheDocument();
    expect(screen.getByText("Test Dosa")).toBeInTheDocument();
    expect(screen.getByText("Vegan status unknown")).toBeInTheDocument();
  });

  it("renders a safe API error state", async () => {
    mocks.fetchRestaurant.mockRejectedValue(new Error("API unavailable"));
    mocks.fetchMenu.mockRejectedValue(new Error("API unavailable"));
    render(await RestaurantDetailsPage({
      params: Promise.resolve({ id: "R001" }),
    }));
    expect(screen.getByText("Unable to load restaurant")).toBeInTheDocument();
  });
});
