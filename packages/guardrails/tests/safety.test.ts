import { describe, expect, it } from "vitest";
import {
  assertBudget,
  assertDishAllowed,
  assertDishAllergenSafe,
  assertDishDietCompatible,
  assertRestaurantOpen,
  GuardrailError,
  type GuardrailDish,
  type GuardrailProfile,
  type GuardrailRestaurant,
} from "../src/index.js";

const profile: GuardrailProfile = {
  diet: "VEG",
  allergens: [],
  defaultBudget: null,
};

const dish: GuardrailDish = {
  id: "D0001",
  name: "Test dish",
  vegType: "veg",
  jainFriendly: true,
  veganStatus: "UNKNOWN",
  allergens: ["milk"],
  price: 100,
};

const restaurant: GuardrailRestaurant = {
  id: "R001",
  isOpen: true,
};

function expectGuardrailCode(code: string, callback: () => void): void {
  try {
    callback();
    throw new Error("Expected guardrail failure");
  } catch (error) {
    expect(error).toBeInstanceOf(GuardrailError);
    expect(error).toMatchObject({ code });
  }
}

describe("shared safety guardrails", () => {
  it("returns specific dietary incompatibility errors", () => {
    expectGuardrailCode("DIETARY_RESTRICTION", () =>
      assertDishDietCompatible(
        { diet: "VEG" },
        { ...dish, vegType: "nonveg" },
      ),
    );
  });

  it("returns specific allergen conflict and missing-information errors", () => {
    expectGuardrailCode("ALLERGEN", () =>
      assertDishAllergenSafe(
        { allergens: ["peanuts"] },
        { ...dish, allergens: ["peanut"] },
      ),
    );
    expectGuardrailCode("ALLERGEN_INFORMATION_MISSING", () =>
      assertDishAllergenSafe(
        { allergens: ["peanuts"] },
        { ...dish, allergens: [] },
      ),
    );
  });

  it("returns specific budget and availability errors", () => {
    expectGuardrailCode("BUDGET_EXCEEDED", () =>
      assertBudget({ defaultBudget: 100 }, 101),
    );
    expectGuardrailCode("RESTAURANT_CLOSED", () =>
      assertRestaurantOpen({ ...restaurant, isOpen: false }),
    );
    expectGuardrailCode("DISH_UNAVAILABLE", () =>
      assertRestaurantOpen(null),
    );
  });

  it("runs all dish checks through assertDishAllowed", () => {
    expectGuardrailCode("DIETARY_RESTRICTION", () =>
      assertDishAllowed(
        profile,
        { ...dish, vegType: "nonveg" },
        restaurant,
      ),
    );
  });
});
