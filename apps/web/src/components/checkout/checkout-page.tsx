"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart/cart-provider";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingIndicator } from "@/components/ui/loading-indicator";
import type { OrderPreview, PlacedOrder } from "@/lib/types";

export function CheckoutPage({ groupId }: { groupId?: string }) {
  const { refresh: refreshCart } = useCart();
  const [preview, setPreview] = useState<OrderPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [highValueStepConfirmed, setHighValueStepConfirmed] = useState(false);
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);
  const initialPreviewStartedRef = useRef(false);

  const createPreview = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPlaced(null);
    setHighValueStepConfirmed(false);
    try {
      const response = await fetch("/api/checkout/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(groupId ? { groupOrderId: groupId } : {}),
      });
      const payload = await response.json() as {
        data?: OrderPreview;
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(payload.error?.message ?? "The order preview failed.");
      }
      if (!payload.data) throw new Error("The order preview was invalid.");
      setPreview(payload.data);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "The order preview failed.",
      );
    } finally {
      setLoading(false);
    }
  }, [groupId]);

  useEffect(() => {
    if (initialPreviewStartedRef.current) return;
    initialPreviewStartedRef.current = true;
    void createPreview();
  }, [createPreview]);

  async function confirm(additionalHighValueConfirmation: boolean) {
    if (!preview || confirming) return;
    if (
      preview.requiresAdditionalConfirmation &&
      !additionalHighValueConfirmation
    ) {
      setError("Complete the separate high-value confirmation step first.");
      return;
    }
    setConfirming(true);
    setError(null);
    try {
      const response = await fetch("/api/checkout/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmed: true,
          additionalHighValueConfirmation,
        }),
      });
      const payload = await response.json() as {
        data?: PlacedOrder;
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(payload.error?.message ?? "Order confirmation failed.");
      }
      if (!payload.data) throw new Error("The order response was invalid.");
      setPlaced(payload.data);
      setPreview(null);
      setHighValueStepConfirmed(false);
      await refreshCart();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Order confirmation failed.",
      );
    } finally {
      setConfirming(false);
    }
  }

  if (loading) {
    return <LoadingIndicator label="Creating a fresh order preview…" />;
  }
  if (placed) {
    return (
      <div className="rounded-[2rem] border border-[#bdd8c3] bg-[#f1faf3] p-8">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#477b52]">
          Order placed
        </p>
        <h2 className="mt-3 text-3xl font-semibold text-[#25211e]">
          {placed.status}
        </h2>
        <p className="mt-3 text-sm text-[#746b64]">
          Order reference: {placed.orderId}
        </p>
        <p className="mt-1 text-sm text-[#746b64]">
          Total: ₹{placed.total}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href={`/orders/${encodeURIComponent(placed.orderId)}`}>
            <Button>Track order</Button>
          </Link>
          <Link href="/orders">
            <Button variant="secondary">View order history</Button>
          </Link>
          <Link href="/restaurants">
            <Button variant="secondary">Continue browsing</Button>
          </Link>
        </div>
      </div>
    );
  }
  if (error) {
    return (
      <div className="space-y-4">
        <ErrorState
          title="Order preview unavailable"
          description={error}
        />
        <Button variant="secondary" onClick={() => void createPreview()}>
          Create fresh preview
        </Button>
      </div>
    );
  }
  if (!preview) return null;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
      <div className="rounded-[1.75rem] border border-[#e5dacd] bg-white p-6">
        <h2 className="text-xl font-semibold">Order review</h2>
        <p className="mt-2 text-sm text-[#746b64]">
          {preview.restaurant.name} · {preview.deliveryAddress}
        </p>
        <div className="mt-6 space-y-4">
          {preview.items.map((item) => (
            <div
              key={item.dishId}
              className="flex items-start justify-between border-b border-[#eadfd6] pb-4"
            >
              <div>
                <p className="font-semibold">{item.name}</p>
                <p className="mt-1 text-xs text-[#746b64]">
                  ₹{item.unitPrice} × {item.quantity}
                </p>
              </div>
              <span className="font-semibold">₹{item.lineTotal}</span>
            </div>
          ))}
        </div>
      </div>

      <aside className="h-fit rounded-[1.75rem] border border-[#e5dacd] bg-[#f4ede6] p-6">
        <h2 className="text-lg font-semibold">Payable amount</h2>
        <dl className="mt-5 space-y-3 text-sm">
          <div className="flex justify-between text-[#746b64]">
            <dt>Subtotal</dt>
            <dd>₹{preview.subtotal}</dd>
          </div>
          <div className="flex justify-between text-[#746b64]">
            <dt>Delivery fee</dt>
            <dd>₹{preview.deliveryFee}</dd>
          </div>
          <div className="flex justify-between border-t border-[#e0d1c4] pt-3 text-base font-semibold">
            <dt>Total</dt>
            <dd>₹{preview.total}</dd>
          </div>
        </dl>
        {preview.requiresAdditionalConfirmation ? (
          <div className="mt-5 space-y-3">
            <p className="rounded-2xl bg-[#fff1e9] p-3 text-xs leading-5 text-[#9a4b35]">
              This order exceeds ₹2,000 and requires separate high-value confirmation.
            </p>
            {highValueStepConfirmed ? (
              <div className="space-y-3 rounded-2xl border border-[#efc8bc] bg-[#fffaf7] p-3">
                <p className="text-xs leading-5 text-[#7d4d42]">
                  Step 2 of 2: Confirm you want to place this ₹{preview.total} order.
                </p>
                <Button
                  type="button"
                  size="lg"
                  className="w-full"
                  disabled={confirming}
                  onClick={() => void confirm(true)}
                >
                  {confirming
                    ? "Confirming…"
                    : "Confirm and place high-value order"}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="w-full"
                  disabled={confirming}
                  onClick={() => setHighValueStepConfirmed(false)}
                >
                  Go back
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                size="lg"
                className="w-full"
                disabled={confirming}
                onClick={() => setHighValueStepConfirmed(true)}
              >
                Continue to high-value confirmation
              </Button>
            )}
          </div>
        ) : (
          <Button
            type="button"
            size="lg"
            className="mt-6 w-full"
            disabled={confirming}
            onClick={() => void confirm(false)}
          >
            {confirming
              ? "Confirming…"
              : "Confirm and place order"}
          </Button>
        )}
        <p className="mt-3 text-[11px] leading-5 text-[#746b64]">
          Confirmation is server-controlled. No confirmation ID is exposed to
          the browser.
        </p>
      </aside>
    </div>
  );
}
