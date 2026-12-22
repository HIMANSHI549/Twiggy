export type DietPreference = "VEG" | "NONVEG" | "JAIN" | "EGGETARIAN";

export interface GuardrailProfile {
  diet: DietPreference;
  allergens: string[];
  defaultBudget: number | null;
}

export interface GuardrailDish {
  id: string;
  name: string;
  vegType: string;
  jainFriendly: boolean;
  allergens: string[];
  price: number;
}

export interface GuardrailRestaurant {
  id: string;
  isOpen: boolean;
}

export class GuardrailError extends Error {
  constructor(
    message: string,
    readonly code:
      | "DIETARY_RESTRICTION"
      | "ALLERGEN"
      | "ALLERGEN_INFORMATION_MISSING"
      | "BUDGET_EXCEEDED"
      | "RESTAURANT_CLOSED"
      | "DISH_UNAVAILABLE",
  ) {
    super(message);
    this.name = "GuardrailError";
  }
}

const allergenAliases: Record<string, string> = {
  peanuts: "peanut",
  "tree nuts": "tree_nut",
  treenut: "tree_nut",
  "tree nut": "tree_nut",
  shellfishes: "shellfish",
};

function normalizeAllergen(allergen: string): string {
  const normalized = allergen.trim().toLowerCase().replace(/[-\s]+/g, "_");
  return allergenAliases[normalized.replace(/_/g, " ")] ??
    allergenAliases[normalized] ??
    normalized;
}

export function assertDishDietCompatible(
  profile: Pick<GuardrailProfile, "diet">,
  dish: Pick<GuardrailDish, "name" | "vegType" | "jainFriendly">,
): void {
  const type = dish.vegType.toLowerCase();
  const compatible =
    profile.diet === "NONVEG" ||
    (profile.diet === "VEG" && type === "veg") ||
    (profile.diet === "EGGETARIAN" && (type === "veg" || type === "egg")) ||
    (profile.diet === "JAIN" && type === "veg" && dish.jainFriendly);

  if (!compatible) {
    throw new GuardrailError(
      `${dish.name} does not meet the user's dietary preference.`,
      "DIETARY_RESTRICTION",
    );
  }
}

export function assertDishAllergenSafe(
  profile: Pick<GuardrailProfile, "allergens">,
  dish: Pick<GuardrailDish, "name" | "allergens">,
): void {
  if (profile.allergens.length === 0) return;
  if (dish.allergens.length === 0) {
    throw new GuardrailError(
      `Allergen information is insufficient to verify ${dish.name}.`,
      "ALLERGEN_INFORMATION_MISSING",
    );
  }

  const declaredAllergens = new Set(dish.allergens.map(normalizeAllergen));
  const conflict = profile.allergens.find((allergen) =>
    declaredAllergens.has(normalizeAllergen(allergen)),
  );
  if (conflict) {
    throw new GuardrailError(
      `${dish.name} contains the declared allergen ${conflict}.`,
      "ALLERGEN",
    );
  }
}

export function assertRestaurantOpen(
  restaurant: GuardrailRestaurant | null,
): asserts restaurant is GuardrailRestaurant {
  if (!restaurant) {
    throw new GuardrailError("The selected dish is unavailable.", "DISH_UNAVAILABLE");
  }
  if (!restaurant.isOpen) {
    throw new GuardrailError(
      "The restaurant is closed and cannot accept orders.",
      "RESTAURANT_CLOSED",
    );
  }
}

export function assertBudget(
  profile: Pick<GuardrailProfile, "defaultBudget">,
  total: number,
): void {
  if (profile.defaultBudget !== null && total > profile.defaultBudget) {
    throw new GuardrailError(
      `The order total exceeds the user's budget of ₹${profile.defaultBudget}.`,
      "BUDGET_EXCEEDED",
    );
  }
}

export function assertDishAllowed(
  profile: GuardrailProfile,
  dish: GuardrailDish,
  restaurant: GuardrailRestaurant | null,
): void {
  assertRestaurantOpen(restaurant);
  assertDishDietCompatible(profile, dish);
  assertDishAllergenSafe(profile, dish);
}
