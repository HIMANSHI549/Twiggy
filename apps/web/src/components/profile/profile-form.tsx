"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useAuth } from "@/components/auth/auth-provider";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import {
  normalizeDietPreference,
  profileSchema,
  type ProfileFormValues,
} from "@/lib/auth-schemas";
import type { AuthenticatedUser, UserProfile } from "@/lib/types";

export function ProfileForm({
  user,
}: {
  user: AuthenticatedUser;
}) {
  const { refresh } = useAuth();
  const [apiError, setApiError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const profile = user.profile;
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      diet: profile ? normalizeDietPreference(profile.diet) : "veg",
      allergens: profile?.allergens ?? [],
      city: profile?.city ?? null,
      deliveryAddress: profile?.deliveryAddress ?? null,
      defaultBudget: profile?.defaultBudget ?? null,
    },
  });

  async function submit(values: ProfileFormValues) {
    setSaved(false);
    setApiError(null);
    try {
      const response = await fetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...values,
          city: values.city || null,
          deliveryAddress: values.deliveryAddress || null,
          defaultBudget: values.defaultBudget ?? null,
        }),
      });
      const payload = await response.json() as {
        data?: UserProfile;
        error?: { message?: string };
      };
      if (!response.ok) {
        setApiError(payload.error?.message ?? "Profile update failed.");
        return;
      }
      await refresh();
      setSaved(true);
    } catch {
      setApiError("Could not connect to the profile service.");
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-6" noValidate>
      {apiError ? <ErrorState title="Unable to save profile" description={apiError} /> : null}
      {saved ? (
        <div role="status" className="rounded-2xl border border-[#bdd8c3] bg-[#f1faf3] p-4 text-sm text-[#377548]">
          Profile preferences saved.
        </div>
      ) : null}

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="mb-2 block text-sm font-semibold">Name</label>
          <Input value={user.name} disabled />
        </div>
        <div>
          <label className="mb-2 block text-sm font-semibold">Email</label>
          <Input value={user.email} disabled />
        </div>
      </div>

      <div>
        <label htmlFor="profile-diet" className="mb-2 block text-sm font-semibold">
          Dietary preference
        </label>
        <select
          id="profile-diet"
          className="h-12 w-full rounded-2xl border border-[#ded3c8] bg-white px-4 text-sm outline-none focus:border-[#e75b38]"
          defaultValue={profile ? normalizeDietPreference(profile.diet) : "veg"}
          {...register("diet")}
        >
          <option value="veg">Vegetarian</option>
          <option value="vegan">Vegan</option>
          <option value="nonveg">Non-vegetarian</option>
          <option value="jain">Jain</option>
          <option value="eggetarian">Eggetarian</option>
        </select>
        {errors.diet ? (
          <p className="mt-1 text-xs text-[#b4422b]">{errors.diet.message}</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="profile-allergens" className="mb-2 block text-sm font-semibold">
          Allergens
        </label>
        <Input
          id="profile-allergens"
          placeholder="peanut, dairy"
          defaultValue={profile?.allergens.join(", ") ?? ""}
          onChange={(event) => {
            const allergens = event.target.value
              .split(",")
              .map((value) => value.trim())
              .filter(Boolean);
            const field = register("allergens");
            field.onChange({
              target: {
                name: "allergens",
                value: allergens,
              },
            });
          }}
        />
        <p className="mt-1 text-xs text-[#746b64]">
          Separate allergen names with commas.
        </p>
        {errors.allergens ? (
          <p className="mt-1 text-xs text-[#b4422b]">
            {errors.allergens.message}
          </p>
        ) : null}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="profile-city" className="mb-2 block text-sm font-semibold">
            City
          </label>
          <Input id="profile-city" placeholder="City" {...register("city")} />
        </div>
        <div>
          <label htmlFor="profile-budget" className="mb-2 block text-sm font-semibold">
            Budget limit
          </label>
          <Input
            id="profile-budget"
            type="number"
            min={1}
            max={1_000_000}
            placeholder="Optional"
            {...register("defaultBudget", {
              setValueAs: (value) =>
                value === "" || value === null ? null : Number(value),
            })}
          />
          {errors.defaultBudget ? (
            <p className="mt-1 text-xs text-[#b4422b]">
              {errors.defaultBudget.message}
            </p>
          ) : null}
        </div>
      </div>

      <div>
        <label htmlFor="profile-address" className="mb-2 block text-sm font-semibold">
          Delivery address
        </label>
        <textarea
          id="profile-address"
          rows={3}
          className="w-full rounded-2xl border border-[#ded3c8] bg-white px-4 py-3 text-sm outline-none focus:border-[#e75b38]"
          placeholder="Delivery address"
          {...register("deliveryAddress")}
        />
        {errors.deliveryAddress ? (
          <p className="mt-1 text-xs text-[#b4422b]">
            {errors.deliveryAddress.message}
          </p>
        ) : null}
      </div>

      <Button type="submit" size="lg" disabled={isSubmitting}>
        {isSubmitting ? "Saving…" : "Save preferences"}
      </Button>
    </form>
  );
}
