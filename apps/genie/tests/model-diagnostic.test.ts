import { describe, expect, it } from "vitest";
import { describeGeminiModel, loadGenieConfig } from "../src/config/env.js";

describe("Gemini startup model diagnostic", () => {
  it("uses the default when no model is configured", () => {
    expect(describeGeminiModel(loadGenieConfig({}).GEMINI_MODEL)).toBe("gemini-3.5-flash-lite");
  });
  it("preserves an explicitly configured model", () => {
    expect(describeGeminiModel(loadGenieConfig({ GEMINI_MODEL: "gemini-2.5-flash" }).GEMINI_MODEL)).toBe("gemini-2.5-flash");
  });
  it("omits unexpected model values", () => {
    expect(describeGeminiModel("unexpected-value")).toBe("[unrecognized model name]");
  });
});
