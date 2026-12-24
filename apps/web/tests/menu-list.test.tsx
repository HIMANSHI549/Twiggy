import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/cart/cart-provider", () => ({
  useCart: () => ({
    addItem: vi.fn(),
    error: null,
  }),
}));

import { MenuList } from "@/components/restaurants/menu-list";

const dish = {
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
};

describe("MenuList", () => {
  it("renders unknown vegan and missing allergen information conservatively", () => {
    render(<MenuList dishes={[dish]} restaurantOpen />);
    expect(screen.getByText("Vegan status unknown")).toBeInTheDocument();
    expect(screen.getByText("Allergen details unavailable")).toBeInTheDocument();
    expect(screen.getByText("Available")).toBeInTheDocument();
  });

  it("shows unavailable dishes for closed restaurants", () => {
    render(<MenuList dishes={[dish]} restaurantOpen={false} />);
    expect(screen.getByText("Unavailable")).toBeInTheDocument();
  });

  it("renders an empty menu state", () => {
    render(<MenuList dishes={[]} restaurantOpen />);
    expect(screen.getByText("No dishes match the current menu filters.")).toBeInTheDocument();
  });
});
