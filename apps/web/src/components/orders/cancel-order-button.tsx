"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { trackedOrderSchema, type TrackedOrder } from "@/lib/cart-schemas";

export function CancelOrderButton({
  orderId,
  onCancelled,
}: {
  orderId: string;
  onCancelled: (order: TrackedOrder) => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancelOrder() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
        method: "DELETE",
        cache: "no-store",
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const detail = payload as { error?: { message?: string } };
        throw new Error(detail.error?.message ?? "The order could not be cancelled.");
      }
      const { data } = trackedOrderSchema.parse(payload);
      onCancelled(data);
      setConfirming(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The order could not be cancelled.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      {confirming ? (
        <>
          <p className="text-sm text-[#625a54]">Cancel this order? This cannot be undone.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" disabled={pending} onClick={() => void cancelOrder()}>
              {pending ? "Cancelling..." : "Confirm cancellation"}
            </Button>
            <Button type="button" size="sm" variant="secondary" disabled={pending}
              onClick={() => { setConfirming(false); setError(null); }}>
              Keep order
            </Button>
          </div>
        </>
      ) : (
        <Button type="button" size="sm" variant="secondary" onClick={() => setConfirming(true)}>
          Cancel order
        </Button>
      )}
      {error ? <p role="alert" className="text-sm text-[#a33d28]">{error}</p> : null}
    </div>
  );
}
