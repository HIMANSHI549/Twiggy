"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { z } from "zod";

const preferences = z.object({
  favoriteDishes: z.array(z.string()),
  favoriteRestaurants: z.array(z.string()),
  favoriteCuisines: z.array(z.string()),
  typicalBudget: z.number().nullable(),
  spiceLevel: z.number().nullable(),
});

export function SavedPreferenceDraft({ onDraft, disabled }: {
  onDraft: (text: string) => void;
  disabled: boolean;
}) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function load() {
    setLoading(true); setMessage(null);
    try {
      const response = await fetch("/api/preferences", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const data = preferences.parse((await response.json()).data);
      const details = [
        data.favoriteDishes.length ? "favorite dishes: " + data.favoriteDishes.join(", ") : "",
        data.favoriteRestaurants.length ? "favorite restaurants: " + data.favoriteRestaurants.join(", ") : "",
        data.favoriteCuisines.length ? "favorite cuisines: " + data.favoriteCuisines.join(", ") : "",
        data.typicalBudget ? "typical budget: INR " + data.typicalBudget : "",
        data.spiceLevel ? "spice preference: " + data.spiceLevel + "/5" : "",
      ].filter(Boolean);
      if (!details.length) {
        setMessage("Save food preferences in your profile first.");
        return;
      }
      onDraft("Suggest food using my saved preferences (" + details.join("; ") + ").");
      setMessage("Preferences added to your draft. Review before sending.");
    } catch {
      setMessage("Saved preferences could not be loaded.");
    } finally { setLoading(false); }
  }

  return (
    <div className="mt-2">
      <Button type="button" size="sm" variant="secondary" disabled={disabled || loading}
        onClick={() => void load()}>{loading ? "Loading..." : "Use saved preferences"}</Button>
      {message ? <p role="status" className="mt-2 text-xs text-[#625a54]">{message}</p> : null}
    </div>
  );
}
