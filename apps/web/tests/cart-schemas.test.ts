import { describe, expect, it } from "vitest";
import {
  addCartItemSchema,
  cartSchema,
  checkoutConfirmationRequestSchema,
  orderListSchema,
  placedOrderSummarySchema,
  previewSchema,
  updateCartItemSchema,
} from "@/lib/cart-schemas";

describe("cart and checkout schemas", () => {
  it("validates backend cart add/update contracts", () => {
    expect(addCartItemSchema.parse({
      dishId: "D0001",
      quantity: 2,
    })).toEqual({ dishId: "D0001", quantity: 2 });
    expect(updateCartItemSchema.parse({ quantity: 3 })).toEqual({
      quantity: 3,
    });
  });

  it("parses backend cart totals and warnings", () => {
    expect(cartSchema.parse({
      data: {
        id: "cart-test",
        items: [{
          id: "item-test",
          dishId: "D0001",
          name: "Test Dosa",
          quantity: 1,
          unitPrice: 343,
          lineTotal: 343,
          restaurant: {
            id: "R001",
            name: "Test Restaurant",
            city: "Bengaluru",
            isOpen: true,
          },
          allergens: [],
        }],
        subtotal: 343,
        deliveryFee: 0,
        total: 343,
        validationWarnings: [],
      },
    }).data.total).toBe(343);
  });

  it("parses order preview without a browser confirmation ID", () => {
    const parsed = previewSchema.parse({
      data: {
        expiresAt: "2099-01-01T00:00:00.000Z",
        restaurant: { id: "R001", name: "Test Restaurant" },
        items: [{
          dishId: "D0001",
          name: "Test Dosa",
          quantity: 1,
          unitPrice: 343,
          lineTotal: 343,
        }],
        subtotal: 343,
        deliveryFee: 0,
        total: 343,
        deliveryAddress: "Test address",
        deliveryEta: null,
        requiresAdditionalConfirmation: false,
      },
    });
    expect(parsed.data).not.toHaveProperty("confirmationId");
  });

  it("strips confirmationId from order list responses", () => {
    const parsed = orderListSchema.parse({
      data: [{
        id: "order-1",
        status: "PLACED",
        subtotal: 343,
        deliveryFee: 0,
        total: 343,
        deliveryAddress: "Test address",
        confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
        createdAt: "2026-12-24T10:00:00.000Z",
        restaurant: { id: "R001", name: "Test Restaurant" },
        items: [{
          dishId: "D0001",
          name: "Test Dosa",
          quantity: 1,
          unitPrice: 343,
        }],
      }],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    });
    expect(parsed.data[0]).not.toHaveProperty("confirmationId");
  });

  it("strips unexpected fields from Genie order summaries and enforces strict confirmation requests", () => {
    const summary = placedOrderSummarySchema.parse({
      data: {
        orderId: "order-1",
        status: "PLACED",
        confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
        restaurant: { id: "R001", name: "Test Restaurant" },
        items: [{
          dishId: "D0001",
          name: "Test Dosa",
          quantity: 1,
          unitPrice: 343,
          lineTotal: 343,
        }],
        subtotal: 343,
        deliveryFee: 0,
        total: 343,
        deliveryAddress: "Test address",
        createdAt: "2026-12-24T10:00:00.000Z",
      },
    });
    expect(summary.data).not.toHaveProperty("confirmationId");
    expect(checkoutConfirmationRequestSchema.safeParse({ confirmed: false }).success).toBe(false);
    expect(checkoutConfirmationRequestSchema.safeParse({ confirmed: true, confirmationId: "x" }).success).toBe(false);
    expect(checkoutConfirmationRequestSchema.parse({ confirmed: true, additionalHighValueConfirmation: true })).toEqual({
      confirmed: true,
      additionalHighValueConfirmation: true,
    });
  });
});
