import { describe, expect, it } from "vitest";
import {
  loginSchema,
  profileSchema,
  registerSchema,
} from "@/lib/auth-schemas";

describe("authentication schemas", () => {
  it("validates login fields", () => {
    expect(loginSchema.safeParse({
      email: "not-an-email",
      password: "",
    }).success).toBe(false);
    expect(loginSchema.safeParse({
      email: "user@example.com",
      password: "password",
    }).success).toBe(true);
  });

  it("requires registration password confirmation", () => {
    expect(registerSchema.safeParse({
      name: "Test User",
      email: "test@example.com",
      password: "password123",
      confirmPassword: "different",
    }).success).toBe(false);
    expect(registerSchema.safeParse({
      name: "Test User",
      email: "test@example.com",
      password: "password123",
      confirmPassword: "password123",
    }).success).toBe(true);
  });

  it("validates backend-supported profile fields", () => {
    expect(profileSchema.safeParse({
      diet: "vegan",
      allergens: ["peanut"],
      city: "Bengaluru",
      deliveryAddress: "Test address",
      defaultBudget: 1000,
    }).success).toBe(true);
    expect(profileSchema.safeParse({
      diet: "unknown",
      allergens: [],
      city: null,
      deliveryAddress: null,
      defaultBudget: null,
    }).success).toBe(false);
  });
});
