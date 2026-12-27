import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CancelOrderButton } from "@/components/orders/cancel-order-button";

afterEach(() => vi.unstubAllGlobals());

describe("CancelOrderButton", () => {
  it("requires confirmation and updates the order after cancellation", async () => {
    const order = {
      id: "order1", status: "CANCELLED", subtotal: 100, deliveryFee: 20, total: 120,
      deliveryAddress: "Example Road", createdAt: "2026-01-01T00:00:00.000Z",
      restaurant: { id: "R001", name: "Cafe" }, items: [],
    };
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: order }) });
    vi.stubGlobal("fetch", fetchMock);
    const onCancelled = vi.fn();
    render(<CancelOrderButton orderId="order1" onCancelled={onCancelled} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));
    await waitFor(() => expect(onCancelled).toHaveBeenCalledWith(order));
    expect(fetchMock).toHaveBeenCalledWith("/api/orders/order1", expect.objectContaining({ method: "DELETE" }));
  });

  it("shows a backend rejection and allows keeping the order", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false, json: async () => ({ error: { message: "The order can no longer be cancelled." } }),
    }));
    const onCancelled = vi.fn();
    render(<CancelOrderButton orderId="order1" onCancelled={onCancelled} />);
    fireEvent.click(screen.getByRole("button", { name: "Cancel order" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm cancellation" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The order can no longer be cancelled.");
    fireEvent.click(screen.getByRole("button", { name: "Keep order" }));
    expect(onCancelled).not.toHaveBeenCalled();
  });
});
