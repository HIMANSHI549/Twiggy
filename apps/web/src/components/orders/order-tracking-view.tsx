"use client";

import Link from "next/link";
import { CancelOrderButton } from "@/components/orders/cancel-order-button";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Clock3, RefreshCw } from "lucide-react";
import {
  formatOrderStatus,
  isTerminalOrderStatus,
  OrderStatusTimeline,
  statusBadgeClass,
} from "@/components/orders/order-status-timeline";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingIndicator } from "@/components/ui/loading-indicator";
import type { TrackedOrder } from "@/lib/cart-schemas";

export const DEFAULT_POLL_INTERVAL_MS = 10_000;

export function OrderTrackingView({
  orderId,
  initialOrder = null,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
}: {
  orderId: string;
  initialOrder?: TrackedOrder | null;
  pollIntervalMs?: number;
}) {
  const [order, setOrder] = useState<TrackedOrder | null>(initialOrder);
  const [loading, setLoading] = useState(initialOrder === null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unauthenticated, setUnauthenticated] = useState(false);

  const fetchOrder = useCallback(
    async (signal?: AbortSignal, silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const response = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}/track`,
          { cache: "no-store", signal },
        );
        if (response.status === 401) {
          setUnauthenticated(true);
          setError("Your session expired. Sign in again to track this order.");
          return;
        }
        const payload = await response.json() as {
          data?: TrackedOrder;
          error?: { message?: string };
        };
        if (!response.ok || !payload.data) {
          throw new Error(
            payload.error?.message ?? "This order could not be loaded.",
          );
        }
        setOrder(payload.data);
        setUnauthenticated(false);
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setError(
          caught instanceof Error
            ? caught.message
            : "This order could not be loaded.",
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [orderId],
  );

  useEffect(() => {
    if (initialOrder !== null) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      void fetchOrder(controller.signal, false);
    }, 0);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [fetchOrder, initialOrder]);

  useEffect(() => {
    if (!order || isTerminalOrderStatus(order.status) || unauthenticated) {
      return;
    }
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      void fetchOrder(controller.signal, true);
    }, pollIntervalMs);

    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, [fetchOrder, order, pollIntervalMs, unauthenticated]);

  if (loading && !order) {
    return (
      <div className="py-16">
        <LoadingIndicator label="Loading order status…" />
      </div>
    );
  }

  if (error && !order) {
    return (
      <div className="space-y-4">
        <ErrorState
          title="Order tracking unavailable"
          description={error}
        />
        <div className="flex flex-wrap gap-3">
          {unauthenticated ? (
            <Link href="/login">
              <Button>Log in</Button>
            </Link>
          ) : (
            <Button variant="secondary" onClick={() => void fetchOrder(undefined, false)}>
              Retry
            </Button>
          )}
          <Link href="/orders">
            <Button variant="secondary">Back to orders</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!order) return null;

  const terminal = isTerminalOrderStatus(order.status);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/orders"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#e75b38]"
        >
          <ArrowLeft size={16} />
          Back to order history
        </Link>
        <div className="flex items-center gap-3">
          {!terminal ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={refreshing}
              onClick={() => void fetchOrder(undefined, true)}
            >
              <RefreshCw
                size={14}
                className={`mr-2 ${refreshing ? "animate-spin" : ""}`}
              />
              {refreshing ? "Refreshing…" : "Refresh status"}
            </Button>
          ) : null}
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${statusBadgeClass(order.status)}`}
          >
            {formatOrderStatus(order.status)}
          </span>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#efc8bc] bg-[#fff4f1] p-4 text-sm text-[#7d4d42]"
        >
          {error}
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <section className="rounded-[1.75rem] border border-[#e5dacd] bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold text-[#25211e]">
                  {order.restaurant.name}
                </h2>
                <p className="mt-1 text-xs text-[#746b64]">
                  Order {order.id}
                </p>
                <p className="mt-1 text-xs text-[#746b64]">
                  Placed {new Date(order.createdAt).toLocaleString()}
                </p>
              </div>
              {order.deliveryEta ? (
                <div className="flex items-center gap-1.5 rounded-full bg-[#f4ede6] px-3 py-1.5 text-xs font-semibold text-[#25211e]">
                  <Clock3 size={14} />
                  {order.deliveryEta.totalMinutes} min ETA
                </div>
              ) : null}
            </div>

            <div className="mt-6">
              <OrderStatusTimeline status={order.status} />
            </div>

            <p className="mt-6 text-xs text-[#8a8179]">
              {terminal
                ? "Automatic updates stopped because this order is complete."
                : "Status updates automatically while this order is in progress."}
            </p>
          </section>

          <section className="rounded-[1.75rem] border border-[#e5dacd] bg-white p-6">
            <h2 className="text-lg font-semibold text-[#25211e]">Items</h2>
            <div className="mt-4 space-y-3">
              {order.items.map((item) => (
                <div
                  key={item.dishId}
                  className="flex items-start justify-between border-b border-[#eadfd6] pb-3 last:border-b-0 last:pb-0"
                >
                  <div>
                    <p className="font-semibold text-[#25211e]">{item.name}</p>
                    <p className="mt-1 text-xs text-[#746b64]">
                      ₹{item.unitPrice} × {item.quantity}
                    </p>
                  </div>
                  <span className="font-semibold text-[#25211e]">
                    ₹{item.unitPrice * item.quantity}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>

        <aside className="h-fit space-y-6 rounded-[1.75rem] border border-[#e5dacd] bg-[#f4ede6] p-6">
          <div>
            <h2 className="text-lg font-semibold text-[#25211e]">
              Order summary
            </h2>
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between text-[#746b64]">
                <dt>Subtotal</dt>
                <dd>₹{order.subtotal}</dd>
              </div>
              <div className="flex justify-between text-[#746b64]">
                <dt>Delivery fee</dt>
                <dd>₹{order.deliveryFee}</dd>
              </div>
              <div className="flex justify-between border-t border-[#e0d1c4] pt-3 text-base font-semibold text-[#25211e]">
                <dt>Total</dt>
                <dd>₹{order.total}</dd>
              </div>
            </dl>
          </div>

          <div className="border-t border-[#e0d1c4] pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#746b64]">
              Delivery address
            </h3>
            <p className="mt-2 text-sm text-[#25211e]">
              {order.deliveryAddress}
            </p>
          </div>

          {(order.status === "PLACED" || order.status === "ACCEPTED") ? (
            <CancelOrderButton orderId={order.id} onCancelled={setOrder} />
          ) : null}

          <div className="flex flex-col gap-2 border-t border-[#e0d1c4] pt-4">
            <Link href="/restaurants">
              <Button variant="secondary" className="w-full">
                Browse restaurants
              </Button>
            </Link>
            <Link
              href="/profile"
              className="py-2 text-center text-sm font-semibold text-[#e75b38]"
            >
              Manage profile
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
