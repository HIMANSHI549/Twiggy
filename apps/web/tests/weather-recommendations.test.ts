import { describe, expect, it } from "vitest";
import { weatherRecommendation } from "@/lib/weather-recommendations";

describe("weather recommendations", () => {
  it.each([
    [35, 61, "Rainy weather"],
    [35, 0, "Hot weather"],
    [18, 0, "Cool weather"],
    [26, 2, "Mild weather"],
  ])("selects a cuisine suggestion for %s C and code %s", (temperature, code, description) => {
    const result = weatherRecommendation(temperature, code);
    expect(result.description).toBe(description);
    expect(result.cuisines).toHaveLength(2);
  });
});
