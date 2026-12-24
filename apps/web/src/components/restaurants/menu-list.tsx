"use client";

import { AlertTriangle, CheckCircle2, Leaf } from "lucide-react";
import { useState } from "react";
import { useCart } from "@/components/cart/cart-provider";
import { Button } from "@/components/ui/button";
import type { MenuDish } from "@/lib/types";

const categoryLabels: Record<string, string> = {
  veg: "Vegetarian",
  egg: "Egg",
  nonveg: "Non-vegetarian",
};

export function MenuList({
  dishes,
  restaurantOpen,
}: {
  dishes: MenuDish[];
  restaurantOpen: boolean;
}) {
  const { addItem, error: cartError } = useCart();
  const [adding, setAdding] = useState<string | null>(null);
  const grouped = new Map<string, MenuDish[]>();
  for (const dish of dishes) {
    const key = dish.vegType.toLowerCase();
    grouped.set(key, [...(grouped.get(key) ?? []), dish]);
  }

  if (dishes.length === 0) {
    return (
      <div className="rounded-[1.75rem] border border-dashed border-[#d9cdbc] bg-[#fffaf5] p-8 text-center text-sm text-[#746b64]">
        No dishes match the current menu filters.
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {cartError ? (
        <div role="alert" className="rounded-2xl border border-[#efc8bc] bg-[#fff4f1] p-4 text-sm text-[#7d4d42]">
          {cartError}
        </div>
      ) : null}
      {[...grouped.entries()].map(([category, categoryDishes]) => (
        <section key={category}>
          <h2 className="text-xl font-semibold text-[#25211e]">
            {categoryLabels[category] ?? category}
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {categoryDishes.map((dish) => (
              <article
                key={dish.id}
                className="rounded-[1.5rem] border border-[#e5dacd] bg-white p-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-[#25211e]">{dish.name}</h3>
                    <p className="mt-1 text-sm text-[#746b64]">
                      {dish.vegType} · {dish.spiceLevel} spice level
                    </p>
                  </div>
                  <span className="text-lg font-semibold text-[#25211e]">
                    ₹{dish.price}
                  </span>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-[#f5ede5] px-3 py-1 text-[#625a54]">
                    {dish.veganStatus === "VERIFIED_VEGAN"
                      ? "Verified vegan"
                      : dish.veganStatus === "VERIFIED_NON_VEGAN"
                        ? "Verified non-vegan"
                        : "Vegan status unknown"}
                  </span>
                  {dish.jainFriendly ? (
                    <span className="rounded-full bg-[#edf6ee] px-3 py-1 text-[#477b52]">
                      Jain-friendly
                    </span>
                  ) : null}
                  {dish.allergens.length === 0 ? (
                    <span className="flex items-center gap-1 rounded-full bg-[#fff1e9] px-3 py-1 text-[#9a4b35]">
                      <AlertTriangle size={12} />
                      Allergen details unavailable
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#fff1e9] px-3 py-1 text-[#9a4b35]">
                      Allergens: {dish.allergens.join(", ")}
                    </span>
                  )}
                </div>
                <div className="mt-4 flex items-center gap-2 text-xs font-semibold">
                  {restaurantOpen && dish.orderable ? (
                    <span className="flex items-center gap-1.5 text-[#477b52]">
                      <CheckCircle2 size={14} />
                      Available
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-[#b4422b]">
                      <AlertTriangle size={14} />
                      Unavailable
                    </span>
                  )}
                  {dish.veganStatus === "VERIFIED_VEGAN" ? (
                    <span className="flex items-center gap-1 text-[#477b52]">
                      <Leaf size={13} />
                      Verified
                    </span>
                  ) : null}
                </div>
                {restaurantOpen && dish.orderable ? (
                  <Button
                    type="button"
                    size="sm"
                    className="mt-5 w-full"
                    disabled={adding === dish.id}
                    onClick={async () => {
                      setAdding(dish.id);
                      await addItem(dish.id, 1);
                      setAdding(null);
                    }}
                  >
                    {adding === dish.id ? "Adding…" : "Add to cart"}
                  </Button>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
