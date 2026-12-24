import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const refreshCartMock = vi.fn();

vi.mock("@/components/cart/cart-provider", () => ({
  useCart: () => ({ refresh: refreshCartMock }),
}));

import { CheckoutPage } from "@/components/checkout/checkout-page";

const preview = {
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
};

describe("CheckoutPage", () => {
  beforeEach(() => {
    refreshCartMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("creates a preview and confirms through the trusted BFF", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: preview }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            orderId: "order-test",
            status: "PLACED",
            total: 343,
          },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);
    render(<CheckoutPage />);
    const confirm = await screen.findByRole("button", {
      name: "Confirm and place order",
    });
    fireEvent.click(confirm);
    await waitFor(() => {
      expect(screen.getByText("Order placed")).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "/api/checkout/confirm",
      expect.objectContaining({ method: "POST" }),
    );
    expect(refreshCartMock).toHaveBeenCalledOnce();
  });

  it("handles stale preview errors and offers a fresh preview", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          error: {
            code: "CART_CHANGED_AFTER_PREVIEW",
            message: "The cart changed after preview.",
          },
        }),
      }));
    render(<CheckoutPage />);
    expect(await screen.findByText("The cart changed after preview.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create fresh preview" })).toBeInTheDocument();
  });

  it("handles expired confirmation errors safely", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: preview }),
      })
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({
          error: {
            code: "ORDER_CONFIRMATION_EXPIRED",
            message: "The order confirmation expired.",
          },
        }),
      }));
    render(<CheckoutPage />);
    const confirm = await screen.findByRole("button", {
      name: "Confirm and place order",
    });
    fireEvent.click(confirm);
    expect(await screen.findByText("The order confirmation expired.")).toBeInTheDocument();
  });

  it("requires genuine two-step high-value confirmation", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            ...preview,
            total: 2500,
            subtotal: 2500,
            requiresAdditionalConfirmation: true,
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            orderId: "order-high-value",
            status: "PLACED",
            total: 2500,
          },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);
    render(<CheckoutPage />);
    const stepOne = await screen.findByRole("button", {
      name: "Continue to high-value confirmation",
    });
    fireEvent.click(stepOne);
    // Step 1 must NOT submit the order yet
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Step 2 of 2/i)).toBeInTheDocument();

    // Go back returns to step 1 without submitting
    fireEvent.click(screen.getByRole("button", { name: "Go back" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", {
      name: "Continue to high-value confirmation",
    }));

    // Step 2 submits with additionalHighValueConfirmation: true
    fireEvent.click(screen.getByRole("button", {
      name: "Confirm and place high-value order",
    }));
    await waitFor(() => {
      expect(screen.getByText("Order placed")).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const confirmRequest = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect(JSON.parse(String(confirmRequest.body))).toEqual({
      confirmed: true,
      additionalHighValueConfirmation: true,
    });
  });

  it("prevents duplicate confirmation submissions", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: preview }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            orderId: "order-test",
            status: "PLACED",
            total: 343,
          },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);
    render(<CheckoutPage />);
    const confirm = await screen.findByRole("button", {
      name: "Confirm and place order",
    });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => {
      expect(screen.getByText("Order placed")).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
