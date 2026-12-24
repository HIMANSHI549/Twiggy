"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  formatOrderStatus,
  statusBadgeClass,
} from "@/components/orders/order-status-timeline";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingIndicator } from "@/components/ui/loading-indicator";
import type { OrderStatus } from "@/lib/cart-schemas";

export interface OrderHistoryItem {
  id: string;
  status: OrderStatus;
  total: number;
  createdAt: string;
  restaurant: { id: string; name: string };
}

export function OrderHistoryList({
  initialOrders,
  initialError = null,
}: {
  initialOrders?: OrderHistoryItem[];
  initialError?: string | null;
}) {
  const [orders, setOrders] = useState<OrderHistoryItem[] | null>(
    initialOrders ?? null,
  );
  const [loading, setLoading] = useState(initialOrders === undefined && !initialError);
  const [error, setError] = useState<string | null>(initialError);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/orders", { cache: "no-store" });
      if (response.status === 401) {
        setError("Your session expired. Sign in again to view your orders.");
        return;
      }
      const payload = await response.json() as {
        data?: OrderHistoryItem[];
        error?: { message?: string };
      };
      if (!response.ok || !payload.data) {
        throw new Error(
          payload.error?.message ?? "Order history could not be loaded.",
        );
      }
      setOrders(payload.data);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Order history could not be loaded.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialOrders !== undefined || initialError) return;
    const timeout = window.setTimeout(() => {
      void loadOrders();
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [initialError, initialOrders, loadOrders]);

  if (loading && !orders) {
    return (
      <div className="py-16">
        <LoadingIndicator label="Loading your orders…" />
      </div>
    );
  }

  if (error && !orders) {
    return (
      <div className="space-y-4">
        <ErrorState title="Orders unavailable" description={error} />
        <Button variant="secondary" onClick={() => void loadOrders()}>
          Retry
        </Button>
      </div>
    );
  }

  if (!orders || orders.length === 0) {
    return (
      <EmptyState
        title="No orders yet"
        description="Your placed orders will appear here."
        action={
          <Link href="/restaurants">
            <Button>Browse restaurants</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {orders.map((order) => (
        <article
          key={order.id}
          className="rounded-[1.5rem] border border-[#e5dacd] bg-white p-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-semibold text-[#25211e]">
                {order.restaurant.name}
              </h2>
              <p className="mt-1 text-xs text-[#746b64]">Order {order.id}</p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${statusBadgeClass(order.status)}`}
            >
              {formatOrderStatus(order.status)}
            </span>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-[#25211e]">
                ₹{order.total}
              </p>
              <p className="mt-1 text-xs text-[#746b64]">
                {new Date(order.createdAt).toLocaleString()}
              </p>
            </div>
            <Link href={`/orders/${encodeURIComponent(order.id)}`}>
              <Button variant="secondary" size="sm">
                Track order
              </Button>
            </Link>
          </div>
        </article>
      ))}
    </div>
  );
}
