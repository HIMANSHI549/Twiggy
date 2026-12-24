"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Cart } from "@/lib/types";
import { useAuth } from "@/components/auth/auth-provider";

interface CartContextValue {
  cart: Cart | null;
  status: "loading" | "ready" | "unauthenticated";
  refresh: () => Promise<void>;
  addItem: (dishId: string, quantity?: number) => Promise<void>;
  updateItem: (dishId: string, quantity: number) => Promise<void>;
  removeItem: (dishId: string) => Promise<void>;
  clear: () => Promise<void>;
  error: string | null;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { status: authStatus } = useAuth();
  const [cart, setCart] = useState<Cart | null>(null);
  const [status, setStatus] = useState<CartContextValue["status"]>("loading");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setStatus("loading");
    setError(null);
    try {
      const response = await fetch("/api/cart", { cache: "no-store" });
      if (response.status === 401) {
        setCart(null);
        setStatus("unauthenticated");
        return;
      }
      const payload = await response.json() as {
        data?: Cart;
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(payload.error?.message ?? "The cart could not be loaded.");
      }
      setCart(payload.data ?? null);
      setStatus("ready");
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The cart could not be loaded.",
      );
      setStatus("ready");
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      if (authStatus === "authenticated") {
        void refresh();
      } else if (authStatus === "unauthenticated") {
        setCart(null);
        setStatus("unauthenticated");
      }
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [authStatus, refresh]);

  useEffect(() => {
    const refreshFromChat = () => {
      void refresh();
    };
    window.addEventListener("twiggy-cart-refresh", refreshFromChat);
    return () =>
      window.removeEventListener("twiggy-cart-refresh", refreshFromChat);
  }, [refresh]);

  async function mutate(
    path: string,
    init: RequestInit,
  ): Promise<void> {
    setError(null);
    try {
      const response = await fetch(path, init);
      const payload = await response.json() as {
        data?: Cart;
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(payload.error?.message ?? "The cart operation failed.");
      }
      setCart(payload.data ?? null);
      setStatus("ready");
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The cart operation failed.",
      );
    }
  }

  const addItem = useCallback(async (
    dishId: string,
    quantity = 1,
  ) => {
    await mutate("/api/cart/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dishId, quantity }),
    });
  }, []);

  const updateItem = useCallback(async (
    dishId: string,
    quantity: number,
  ) => {
    await mutate(`/api/cart/items/${encodeURIComponent(dishId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ quantity }),
    });
  }, []);

  const removeItem = useCallback(async (dishId: string) => {
    await mutate(`/api/cart/items/${encodeURIComponent(dishId)}`, {
      method: "DELETE",
    });
  }, []);

  const clear = useCallback(async () => {
    await mutate("/api/cart", { method: "DELETE" });
  }, []);

  const value = useMemo(
    () => ({
      cart,
      status,
      refresh,
      addItem,
      updateItem,
      removeItem,
      clear,
      error,
    }),
    [cart, status, refresh, addItem, updateItem, removeItem, clear, error],
  );

  return (
    <CartContext.Provider value={value}>{children}</CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider.");
  return context;
}
