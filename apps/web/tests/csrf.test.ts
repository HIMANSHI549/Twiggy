import { describe, expect, it } from "vitest";
import { validateSameOrigin } from "@/lib/csrf";

describe("same-origin CSRF protection", () => {
  it("accepts same-origin browser requests", () => {
    expect(validateSameOrigin({
      headers: {
        get: (name: string) =>
          name === "origin"
            ? "http://localhost:3000"
            : name === "sec-fetch-site"
              ? "same-origin"
              : null,
      },
    } as unknown as Request)).toBe(true);
  });

  it("rejects cross-origin and missing-origin requests", () => {
    expect(validateSameOrigin({
      headers: {
        get: (name: string) =>
          name === "origin" ? "https://attacker.example" : null,
      },
    } as unknown as Request)).toBe(false);
    expect(validateSameOrigin({
      headers: { get: () => null },
    } as unknown as Request)).toBe(false);
  });
});
