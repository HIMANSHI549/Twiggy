"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { GroupView } from "@/lib/group-types";
import type { MenuDish } from "@/lib/types";

export function GroupDetail({ initialGroup, dishes }: { initialGroup: GroupView; dishes: MenuDish[] }) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [group, setGroup] = useState(initialGroup);
  const [quantities, setQuantities] = useState<Record<string, number>>(
    Object.fromEntries(initialGroup.items.filter(i => i.mine).map(i => [i.dishId, i.quantity])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function update(dishId?: string, remove = false) {
    setBusy(true); setError(null);
    try {
      const base = "/api/groups/" + encodeURIComponent(group.id);
      const response = await fetch(dishId ? base + "/items/" + encodeURIComponent(dishId) : base, {
        method: dishId ? (remove ? "DELETE" : "PUT") : "GET",
        headers: { "Content-Type": "application/json" },
        body: dishId && !remove ? JSON.stringify({ quantity: quantities[dishId] ?? 1 }) : undefined,
        cache: "no-store",
      });
      const payload = await response.json() as { data?: GroupView; error?: { message?: string } };
      if (!response.ok || !payload.data) throw new Error(payload.error?.message ?? "Group update failed.");
      setGroup(payload.data);
      setQuantities(Object.fromEntries(payload.data.items.filter(i => i.mine).map(i => [i.dishId, i.quantity])));
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Group update failed."); }
    finally { setBusy(false); }
  }

  function reviewOrder() {
    setError(null);
    try {
      startNavigation(() => router.push(`/checkout?group=${encodeURIComponent(group.id)}`));
    } catch {
      setError("Could not open combined checkout. Please try again.");
    }
  }

  return (
    <div className="mt-8 space-y-8">
      {error ? <p role="alert" className="text-red-700">{error}</p> : null}
      {group.inviteToken && group.status === "OPEN" ? (
        <p className="rounded-2xl bg-[#f4ede6] p-4 text-sm">Share this invite code with members <strong className="break-all">{group.inviteToken}</strong></p>
      ) : null}
      <section className="rounded-3xl border border-[#e5dacd] bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Shared cart - {group.status}</h2>
          <Button type="button" variant="secondary" size="sm" disabled={busy} onClick={() => void update()}>Refresh</Button>
        </div>
        <p className="mt-2 text-sm">Members {group.members.map(m => m.name).join(", ")}</p>
        <div className="mt-4 space-y-2">
          {group.items.length ? group.items.map(item => (
            <div key={item.ownerId + item.dishId} className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm">
              <span>{item.name} x {item.quantity} - {item.ownerName}</span><span>INR {item.lineTotal}</span>
            </div>
          )) : <p className="text-sm">The shared cart is empty.</p>}
        </div>
        <p className="mt-4 font-semibold">Total INR {group.total}</p>
        {group.order ? (
          <div className="mt-4 text-sm">
            <p>Combined order status {group.order.status}</p>
            {group.organizer ? <Link className="underline" href={`/orders/${encodeURIComponent(group.order.id)}`}>Track combined order</Link> : null}
          </div>
        ) : null}
        {group.status === "OPEN" ? (
          group.organizer ? (
            <div className="mt-4 space-y-2">
              <Button type="button" disabled={busy || navigating || !group.items.length} onClick={reviewOrder}>
                {navigating ? "Opening checkout..." : "Review and checkout"}
              </Button>
              {!group.items.length ? <p className="text-sm">Add dishes before reviewing the combined order.</p> : null}
            </div>
          ) : <p className="mt-4 text-sm">
            The organizer can review and confirm the combined order.
            {group.organizerName ? ` Organizer: ${group.organizerName}.` : null}
          </p>
        ) : null}
      </section>
      {group.status === "OPEN" ? (
        <section>
          <h2 className="text-xl font-semibold">Add your dishes</h2>
          <p className="mt-2 text-sm">Your dietary and budget settings are checked when you save.</p>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {dishes.map(dish => {
              const mine = group.items.some(i => i.mine && i.dishId === dish.id);
              return (
                <div key={dish.id} className="rounded-2xl border border-[#e5dacd] bg-white p-4">
                  <h3 className="font-semibold">{dish.name}</h3>
                  <p className="text-sm">INR {dish.price}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input aria-label={"Quantity for " + dish.name} type="number" min={1} max={99}
                      value={quantities[dish.id] ?? 1} disabled={busy || !dish.orderable}
                      onChange={e => setQuantities(q => ({ ...q, [dish.id]: Number(e.target.value) }))}
                      className="w-16 rounded-lg border p-2" />
                    <Button type="button" size="sm" disabled={busy || !dish.orderable || !Number.isInteger(quantities[dish.id] ?? 1) || (quantities[dish.id] ?? 1) < 1 || (quantities[dish.id] ?? 1) > 99}
                      onClick={() => void update(dish.id)}>Save</Button>
                    {mine ? <Button type="button" variant="secondary" size="sm" disabled={busy}
                      onClick={() => void update(dish.id, true)}>Remove</Button> : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
