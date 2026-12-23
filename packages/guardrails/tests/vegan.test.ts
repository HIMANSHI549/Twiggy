import { describe, expect, it } from "vitest";
import {
  assertDishDietCompatible,
  assertCartMatchesSnapshot,
  GuardrailError,
  type GuardrailDish,
} from "../src/index.js";

function dish(
  veganStatus: GuardrailDish["veganStatus"],
): Pick<GuardrailDish, "name" | "vegType" | "jainFriendly" | "veganStatus"> {
  return {
    name: "Test dish",
    vegType: "veg",
    jainFriendly: true,
    veganStatus,
  };
}

describe("vegan dietary guardrail", () => {
  it("allows only dishes with verified vegan status", () => {
    expect(() => assertDishDietCompatible(
      { diet: "VEGAN" },
      dish("VERIFIED_VEGAN"),
    )).not.toThrow();
  });

  describe("cart preview invalidation", () => {
    it("accepts the exact preview snapshot", () => {
      expect(() => assertCartMatchesSnapshot(
        [{ dishId: "D0001", quantity: 1 }],
        [{ dishId: "D0001", quantity: 1 }],
      )).not.toThrow();
    });

    it.each([
      {
        name: "quantity",
        snapshot: [{ dishId: "D0001", quantity: 1 }],
        cart: [{ dishId: "D0001", quantity: 2 }],
      },
      {
        name: "dish",
        snapshot: [{ dishId: "D0001", quantity: 1 }],
        cart: [{ dishId: "D0002", quantity: 1 }],
      },
      {
        name: "item count",
        snapshot: [{ dishId: "D0001", quantity: 1 }],
        cart: [
          { dishId: "D0001", quantity: 1 },
          { dishId: "D0002", quantity: 1 },
        ],
      },
    ])("rejects $name changes after preview", ({ snapshot, cart }) => {
      expect(() => assertCartMatchesSnapshot(snapshot, cart)).toThrowError(
        expect.objectContaining({ code: "CART_CHANGED_AFTER_PREVIEW" }),
      );
    });
  });

  it("rejects verified non-vegan dishes", () => {
    expect(() => assertDishDietCompatible(
      { diet: "VEGAN" },
      dish("VERIFIED_NON_VEGAN"),
    )).toThrowError(
      expect.objectContaining({ code: "DIETARY_RESTRICTION" }),
    );
  });

  it("conservatively rejects unknown vegan status", () => {
    try {
      assertDishDietCompatible({ diet: "VEGAN" }, dish("UNKNOWN"));
      throw new Error("Expected guardrail failure");
    } catch (error) {
      expect(error).toBeInstanceOf(GuardrailError);
      expect(error).toMatchObject({
        code: "VEGAN_INFORMATION_UNVERIFIED",
      });
    }
  });
});
