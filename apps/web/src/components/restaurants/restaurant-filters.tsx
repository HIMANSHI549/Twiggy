"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { RestaurantSearch } from "@/lib/restaurant-schemas";

export function RestaurantFilters({
  initial,
}: {
  initial: RestaurantSearch;
}) {
  const router = useRouter();
  const [cuisine, setCuisine] = useState(initial.cuisine ?? "");
  const [city, setCity] = useState(initial.city ?? "");
  const [diet, setDiet] = useState(initial.diet ?? "");
  const [maxPrice, setMaxPrice] = useState(
    initial.maxPrice === undefined ? "" : String(initial.maxPrice),
  );
  const [minRating, setMinRating] = useState(
    initial.minRating === undefined ? "" : String(initial.minRating),
  );
  const [isOpen, setIsOpen] = useState(initial.isOpen ?? "");

  function applyFilters(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (cuisine.trim()) params.set("cuisine", cuisine.trim());
    if (city.trim()) params.set("city", city.trim());
    if (diet) params.set("diet", diet);
    if (maxPrice) params.set("maxPrice", maxPrice);
    if (minRating) params.set("minRating", minRating);
    if (isOpen) params.set("isOpen", isOpen);
    params.set("page", "1");
    router.push(`/restaurants?${params.toString()}`);
  }

  function resetFilters() {
    setCuisine("");
    setCity("");
    setDiet("");
    setMaxPrice("");
    setMinRating("");
    setIsOpen("");
    router.push("/restaurants");
  }

  return (
    <form
      onSubmit={applyFilters}
      className="rounded-[1.75rem] border border-[#e5dacd] bg-white p-5 shadow-[0_10px_35px_rgba(71,51,37,0.06)]"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="filter-cuisine" className="mb-2 block text-sm font-semibold">
            Cuisine
          </label>
          <Input
            id="filter-cuisine"
            value={cuisine}
            onChange={(event) => setCuisine(event.target.value)}
            placeholder="e.g. South Indian"
          />
        </div>
        <div>
          <label htmlFor="filter-city" className="mb-2 block text-sm font-semibold">
            City
          </label>
          <Input
            id="filter-city"
            value={city}
            onChange={(event) => setCity(event.target.value)}
            placeholder="e.g. Bengaluru"
          />
        </div>
        <div>
          <label htmlFor="filter-diet" className="mb-2 block text-sm font-semibold">
            Dietary compatibility
          </label>
          <select
            id="filter-diet"
            value={diet}
            onChange={(event) => setDiet(event.target.value)}
            className="h-12 w-full rounded-2xl border border-[#ded3c8] bg-white px-4 text-sm outline-none focus:border-[#e75b38]"
          >
            <option value="">Any diet</option>
            <option value="veg">Vegetarian</option>
            <option value="vegan">Verified vegan</option>
            <option value="nonveg">Non-vegetarian</option>
            <option value="jain">Jain</option>
            <option value="eggetarian">Eggetarian</option>
          </select>
        </div>
        <div>
          <label htmlFor="filter-price" className="mb-2 block text-sm font-semibold">
            Maximum dish price
          </label>
          <Input
            id="filter-price"
            type="number"
            min={0}
            value={maxPrice}
            onChange={(event) => setMaxPrice(event.target.value)}
            placeholder="Optional"
          />
        </div>
        <div>
          <label htmlFor="filter-rating" className="mb-2 block text-sm font-semibold">
            Minimum rating
          </label>
          <Input
            id="filter-rating"
            type="number"
            min={0}
            max={5}
            step={0.1}
            value={minRating}
            onChange={(event) => setMinRating(event.target.value)}
            placeholder="Optional"
          />
        </div>
        <div>
          <label htmlFor="filter-open" className="mb-2 block text-sm font-semibold">
            Availability
          </label>
          <select
            id="filter-open"
            value={isOpen}
            onChange={(event) => setIsOpen(event.target.value)}
            className="h-12 w-full rounded-2xl border border-[#ded3c8] bg-white px-4 text-sm outline-none focus:border-[#e75b38]"
          >
            <option value="">Any availability</option>
            <option value="true">Open now</option>
            <option value="false">Closed</option>
          </select>
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button type="submit">Apply filters</Button>
        <Button type="button" variant="secondary" onClick={resetFilters}>
          Clear filters
        </Button>
      </div>
    </form>
  );
}
