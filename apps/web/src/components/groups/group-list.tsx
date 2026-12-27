"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { GroupSummary } from "@/lib/group-types";

export function GroupList({ groups, initialRestaurant, initialError }: {
  groups: GroupSummary[]; initialRestaurant: string; initialError: string | null;
}) {
  const router = useRouter();
  const [restaurant, setRestaurant] = useState(initialRestaurant);
  const [invite, setInvite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);

  async function submit(join: boolean) {
    setBusy(true); setError(null);
    try {
      const response = await fetch(join ? "/api/groups/join" : "/api/groups", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(join ? { inviteToken: invite.trim() } : { restaurantId: restaurant.trim().toUpperCase() }),
      });
      const payload = await response.json() as { data?: { id: string }; error?: { message?: string } };
      if (!response.ok || !payload.data) throw new Error(payload.error?.message ?? "Group request failed.");
      router.push("/groups/" + encodeURIComponent(payload.data.id));
      router.refresh();
    } catch (caught) { setError(caught instanceof Error ? caught.message : "Group request failed."); }
    finally { setBusy(false); }
  }
  return (
    <div className="mt-8 max-w-3xl space-y-6">
      {error ? <p role="alert">{error}</p> : null}
      <form className="space-y-3 rounded-3xl border border-[#e5dacd] bg-white p-6"
        onSubmit={e => { e.preventDefault(); void submit(false); }}>
        <h2 className="font-semibold">Create a group</h2>
        <label className="block text-sm">Restaurant ID
          <input className="mt-1 block rounded-xl border p-2" value={restaurant} onChange={e => setRestaurant(e.target.value)} placeholder="R001" required />
        </label>
        <Link className="text-sm underline" href="/restaurants">Browse restaurants</Link>
        <div><Button disabled={busy || !restaurant.trim()}>Create group</Button></div>
      </form>
      <form className="space-y-3 rounded-3xl border border-[#e5dacd] bg-white p-6"
        onSubmit={e => { e.preventDefault(); void submit(true); }}>
        <h2 className="font-semibold">Join a group</h2>
        <label className="block text-sm">Invite code
          <input className="mt-1 block rounded-xl border p-2" value={invite} onChange={e => setInvite(e.target.value)} required />
        </label>
        <Button disabled={busy || !invite.trim()}>Join group</Button>
      </form>
      <section className="space-y-3">
        <h2 className="font-semibold">Your groups</h2>
        {groups.length ? groups.map(g => <Link key={g.id} href={`/groups/${encodeURIComponent(g.id)}`}
          className="block rounded-xl border bg-white p-3 text-sm">{g.restaurantId ?? "Group"} - {g.status}</Link>)
          : <p className="text-sm">No groups yet.</p>}
      </section>
    </div>
  );
}
