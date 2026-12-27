"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { z } from "zod";

const preferenceSchema = z.object({
  favoriteDishes: z.array(z.string()),
  favoriteRestaurants: z.array(z.string()),
  favoriteCuisines: z.array(z.string()),
  typicalBudget: z.number().int().positive().nullable(),
  spiceLevel: z.number().int().min(1).max(5).nullable(),
});
type Preferences = z.infer<typeof preferenceSchema>;
const empty: Preferences = {
  favoriteDishes: [], favoriteRestaurants: [], favoriteCuisines: [],
  typicalBudget: null, spiceLevel: null,
};

export function FoodPreferences() {
  const [values, setValues] = useState<Preferences>(empty);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/preferences", { cache: "no-store", signal: controller.signal });
        if (!response.ok) throw new Error();
        const payload = await response.json();
        setValues(preferenceSchema.parse(payload.data));
      } catch {
        if (!controller.signal.aborted) setError("Food preferences could not be loaded. Refresh to try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(null); setMessage(null);
    try {
      const form = new FormData(event.currentTarget);
      const list = (key: string) => String(form.get(key) ?? "").split(",").map(s => s.trim()).filter(Boolean);
      const budget = String(form.get("budget") ?? "");
      const spice = String(form.get("spice") ?? "");
      const body = preferenceSchema.parse({
        favoriteDishes: list("dishes"), favoriteRestaurants: list("restaurants"),
        favoriteCuisines: list("cuisines"), typicalBudget: budget ? Number(budget) : null,
        spiceLevel: spice ? Number(spice) : null,
      });
      const response = await fetch("/api/preferences", {
        method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      if (!response.ok) throw new Error();
      const payload = await response.json();
      setValues(preferenceSchema.parse(payload.data));
      setMessage("Food preferences saved.");
    } catch {
      setError("Could not save food preferences. Check the values and try again.");
    } finally { setSaving(false); }
  }

  if (loading) return <p>Loading food preferences...</p>;
  if (error && !message && values === empty) return <p role="alert">{error}</p>;
  return (
    <section className="mt-8 max-w-3xl rounded-[2rem] border border-[#e5dacd] bg-white p-7 sm:p-9">
      <h2 className="text-xl font-semibold">Saved food preferences</h2>
      <p className="mt-2 text-sm text-[#746b64]">Save favorites for later discovery. Dietary and allergy settings remain in your profile.</p>
      <form onSubmit={(event) => void save(event)} className="mt-5 space-y-4">
        {([
          ["dishes", "Favorite dishes", values.favoriteDishes],
          ["restaurants", "Favorite restaurants", values.favoriteRestaurants],
          ["cuisines", "Favorite cuisines", values.favoriteCuisines],
        ] as const).map(([key, label, list]) => (
          <label key={key} className="block text-sm font-semibold">
            {label}
            <input name={key} defaultValue={list.join(", ")} placeholder="Separate with commas"
              className="mt-2 block w-full rounded-xl border border-[#ded3c8] px-4 py-2 font-normal" />
          </label>
        ))}
        <label className="block text-sm font-semibold">Typical budget (INR)
          <input name="budget" type="number" min="1" max="1000000" defaultValue={values.typicalBudget ?? ""}
            className="mt-2 block rounded-xl border border-[#ded3c8] px-4 py-2 font-normal" />
        </label>
        <label className="block text-sm font-semibold">Spice preference
          <select name="spice" defaultValue={values.spiceLevel ?? ""}
            className="mt-2 block rounded-xl border border-[#ded3c8] px-4 py-2 font-normal">
            <option value="">No preference</option>
            {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        {error ? <p role="alert">{error}</p> : null}
        {message ? <p role="status">{message}</p> : null}
        <Button type="submit" disabled={saving}>{saving ? "Saving..." : "Save food preferences"}</Button>
      </form>
      {values.favoriteCuisines.length ? (
        <div className="mt-5 flex flex-wrap gap-3">
          {values.favoriteCuisines.map(cuisine => (
            <Link key={cuisine} href={`/restaurants?${new URLSearchParams({ cuisine })}`}
              className="text-sm text-[#b4422b] underline">Explore {cuisine}</Link>
          ))}
        </div>
      ) : null}
    </section>
  );
}
