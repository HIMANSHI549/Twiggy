import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  updateItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
  refresh: vi.fn(),
  error: null as string | null,
  validationWarnings: [] as Array<{ dishId?: string; code: string; message: string }>,
}));

vi.mock("@/components/cart/cart-provider", () => ({
  useCart: () => ({
    cart: {
      id: "cart-test",
      items: [{
        id: "item-test",
        dishId: "D0001",
        name: "Test Dosa",
        quantity: 2,
        unitPrice: 343,
        lineTotal: 686,
        restaurant: {
          id: "R001",
          name: "Test Restaurant",
          city: "Bengaluru",
          isOpen: true,
        },
        allergens: [],
      }],
      subtotal: 686,
      deliveryFee: 0,
      total: 686,
      validationWarnings: mocks.validationWarnings,
    },
    status: "ready",
    error: mocks.error,
    updateItem: mocks.updateItem,
    removeItem: mocks.removeItem,
    clear: mocks.clear,
    refresh: mocks.refresh,
  }),
}));

import { CartPage } from "@/components/cart/cart-page";

describe("CartPage", () => {
  it("renders backend totals and quantity controls", () => {
    mocks.error = null;
    mocks.validationWarnings = [];
    render(<CartPage />);
    expect(screen.getByText("Test Dosa")).toBeInTheDocument();
    expect(screen.getAllByText("₹686")).toHaveLength(3);
    expect(screen.getByText("Allergen details unavailable")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", {
      name: "Increase Test Dosa quantity",
    }));
    expect(mocks.updateItem).toHaveBeenCalledWith("D0001", 3);
  });

  it("removes an item", () => {
    mocks.error = null;
    mocks.validationWarnings = [];
    render(<CartPage />);
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(mocks.removeItem).toHaveBeenCalledWith("D0001");
  });

  it("displays backend validation warnings and inline mutation errors without hiding cart items", () => {
    mocks.error = "Order exceeds your configured budget.";
    mocks.validationWarnings = [{
      dishId: "D0001",
      code: "RESTAURANT_CLOSED",
      message: "The restaurant is closed and cannot accept orders.",
    }];
    render(<CartPage />);
    expect(screen.getByText("Test Dosa")).toBeInTheDocument();
    expect(screen.getByText("Order exceeds your configured budget.")).toBeInTheDocument();
    expect(screen.getByText("The restaurant is closed and cannot accept orders.")).toBeInTheDocument();
  });
});
