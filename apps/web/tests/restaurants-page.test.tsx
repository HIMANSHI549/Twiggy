import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchRestaurants: vi.fn(),
  push: vi.fn(),
}));

vi.mock("@/lib/restaurant-data", () => ({
  fetchRestaurants: mocks.fetchRestaurants,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));

import RestaurantsPage from "@/app/restaurants/page";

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
  deliveryEta: null,
};

describe("RestaurantsPage", () => {
  beforeEach(() => {
    mocks.fetchRestaurants.mockReset();
  });

  it("renders live restaurant results", async () => {
    mocks.fetchRestaurants.mockResolvedValue({
      data: [restaurant],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    render(await RestaurantsPage({
      searchParams: Promise.resolve({ city: "Bengaluru" }),
    }));
    expect(screen.getByText("Test Restaurant")).toBeInTheDocument();
    expect(screen.getByText("1 restaurant found")).toBeInTheDocument();
  });

  it("renders empty results", async () => {
    mocks.fetchRestaurants.mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    });
    render(await RestaurantsPage({
      searchParams: Promise.resolve({}),
    }));
    expect(screen.getByText("No restaurants match")).toBeInTheDocument();
  });

  it("renders a retry state on API errors", async () => {
    mocks.fetchRestaurants.mockRejectedValue(new Error("API unavailable"));
    render(await RestaurantsPage({
      searchParams: Promise.resolve({ city: "Bengaluru" }),
    }));
    expect(screen.getByText("Restaurant discovery is unavailable")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Retry" })).toHaveAttribute(
      "href",
      "/restaurants?city=Bengaluru&page=1&limit=20",
    );
  });
});
