import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ status: "authenticated" }),
}));
import {
  CartProvider,
  useCart,
} from "@/components/cart/cart-provider";

const cart = {
  id: "cart-test",
  items: [],
  subtotal: 0,
  deliveryFee: 0,
  total: 0,
  validationWarnings: [],
};

function Probe() {
  const { cart: current, addItem, error } = useCart();
  return (
    <div>
      <span>{current ? "loaded" : "empty"}</span>
      <span>{error ?? "no-error"}</span>
      <button type="button" onClick={() => void addItem("D0001", 1)}>
        add
      </button>
    </div>
  );
}

describe("CartProvider", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads cart state and adds a dish through the BFF", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: cart }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ data: cart }),
      });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <CartProvider>
        <Probe />
      </CartProvider>,
    );
    expect(await screen.findByText("loaded")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "add" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenNthCalledWith(
        2,
        "/api/cart/items",
        expect.objectContaining({ method: "POST" }),
      );
    });
  });

  it("shows failed cart operations safely", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ data: cart }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: async () => ({
          error: { code: "DIETARY_RESTRICTION", message: "Dietary restriction." },
        }),
      }));
    render(
      <CartProvider>
        <Probe />
      </CartProvider>,
    );
    await screen.findByText("loaded");
    fireEvent.click(screen.getByRole("button", { name: "add" }));
    expect(await screen.findByText("Dietary restriction.")).toBeInTheDocument();
  });
});
