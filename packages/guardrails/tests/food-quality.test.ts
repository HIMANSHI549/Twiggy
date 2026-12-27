import { describe, expect, it } from "vitest";
import { assertBudget, assertDishAllowed, assertDishAllergenSafe } from "../src/index.js";

const dish = {
  id: "D0001", name: "Test meal", vegType: "veg", jainFriendly: true,
  veganStatus: "UNKNOWN" as const, allergens: ["soy"], price: 100,
};
const open = { id: "R001", isOpen: true };
const profile = { diet: "VEG" as const, allergens: [], defaultBudget: 200 };

describe("food-rule edge cases", () => {
  it.each([
    ["milk", "dairy"], ["whey", "dairy"], ["groundnuts", "peanut"],
    ["soybeans", "soy"], ["almonds", "tree_nut"], ["prawns", "shellfish"],
    ["eggs", "egg"], ["wheat", "gluten"],
  ])("matches %s to the menu category %s", (allergen, label) => {
    expect(() => assertDishAllergenSafe({ allergens: [allergen] }, { ...dish, allergens: [label] }))
      .toThrowError(expect.objectContaining({ code: "ALLERGEN" }));
  });

  it("handles multiple labels and precautionary statements", () => {
    expect(() => assertDishAllergenSafe({ allergens: ["milk"] },
      { ...dish, allergens: ["may contain traces of milk, soy"] }))
      .toThrowError(expect.objectContaining({ code: "ALLERGEN" }));
    expect(() => assertDishAllergenSafe({ allergens: ["soy and peanuts"] },
      { ...dish, allergens: ["peanut"] }))
      .toThrowError(expect.objectContaining({ code: "ALLERGEN" }));
  });

  it.each(["", "unknown", "unknown ingredients", "not specified", "unverified", "n/a"])(
    "rejects incomplete allergen information %s when restrictions exist", label => {
      expect(() => assertDishAllergenSafe({ allergens: ["milk"] },
        { ...dish, allergens: ["soy", label] }))
        .toThrowError(expect.objectContaining({ code: "ALLERGEN_INFORMATION_MISSING" }));
    },
  );

  it("keeps peanut and tree-nut categories distinct", () => {
    expect(() => assertDishAllergenSafe({ allergens: ["peanut"] },
      { ...dish, allergens: ["tree_nut"] })).not.toThrow();
  });

  it.each([
    ["VEG", "egg", false], ["JAIN", "nonveg", true],
    ["EGGETARIAN", "nonveg", false],
  ] as const)("rejects incompatible %s / %s dishes", (diet, vegType, jainFriendly) => {
    expect(() => assertDishAllowed({ ...profile, diet }, { ...dish, vegType, jainFriendly }, open))
      .toThrowError(expect.objectContaining({ code: "DIETARY_RESTRICTION" }));
  });

  it("rejects closed restaurants even for an otherwise compatible dish", () => {
    expect(() => assertDishAllowed(profile, dish, { ...open, isOpen: false }))
      .toThrowError(expect.objectContaining({ code: "RESTAURANT_CLOSED" }));
  });

  it("allows the exact budget boundary and rejects excess", () => {
    expect(() => assertBudget(profile, 200)).not.toThrow();
    expect(() => assertBudget(profile, 201))
      .toThrowError(expect.objectContaining({ code: "BUDGET_EXCEEDED" }));
  });

  it.each([NaN, Infinity, -1, 1.5])("rejects invalid totals %s", total => {
    expect(() => assertBudget(profile, total))
      .toThrowError(expect.objectContaining({ code: "INVALID_BUDGET" }));
  });
});
