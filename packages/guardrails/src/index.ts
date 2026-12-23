export type DietPreference = "VEG" | "VEGAN" | "NONVEG" | "JAIN" | "EGGETARIAN";
export type VeganStatus = "VERIFIED_VEGAN" | "VERIFIED_NON_VEGAN" | "UNKNOWN";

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
  veganStatus: VeganStatus;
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
      | "VEGAN_INFORMATION_UNVERIFIED"
      | "ALLERGEN"
      | "ALLERGEN_INFORMATION_MISSING"
      | "BUDGET_EXCEEDED"
      | "RESTAURANT_CLOSED"
      | "DISH_UNAVAILABLE"
      | "CART_CHANGED_AFTER_PREVIEW",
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
  dish: Pick<GuardrailDish, "name" | "vegType" | "jainFriendly" | "veganStatus">,
): void {
  if (profile.diet === "VEGAN") {
    if (dish.veganStatus === "UNKNOWN") {
      throw new GuardrailError(
        `Vegan safety is unverified for ${dish.name}.`,
        "VEGAN_INFORMATION_UNVERIFIED",
      );
    }
    if (dish.veganStatus !== "VERIFIED_VEGAN") {
      throw new GuardrailError(
        `${dish.name} is verified as not vegan.`,
        "DIETARY_RESTRICTION",
      );
    }
    return;
  }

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

export function assertCartMatchesSnapshot(
  snapshotItems: ReadonlyArray<{ dishId: string; quantity: number }>,
  cartItems: ReadonlyArray<{ dishId: string; quantity: number }>,
): void {
  if (snapshotItems.length !== cartItems.length) {
    throw new GuardrailError(
      "The cart changed after the order preview. Preview the order again.",
      "CART_CHANGED_AFTER_PREVIEW",
    );
  }

  const snapshotByDish = new Map(
    snapshotItems.map((item) => [item.dishId, item.quantity]),
  );
  const cartByDish = new Map(cartItems.map((item) => [item.dishId, item.quantity]));
  if (
    snapshotByDish.size !== snapshotItems.length ||
    cartByDish.size !== cartItems.length ||
    snapshotItems.some((item) =>
      cartByDish.get(item.dishId) !== snapshotByDish.get(item.dishId),
    )
  ) {
    throw new GuardrailError(
      "The cart changed after the order preview. Preview the order again.",
      "CART_CHANGED_AFTER_PREVIEW",
    );
  }
}
