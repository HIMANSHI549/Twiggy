import "dotenv/config";
import { readFileSync } from "node:fs";
import { loadGenieConfig } from "../../apps/genie/src/config/env.js";
import { GeminiBudgetGuard, costNanoUsd, MAX_INPUT_TOKENS, MAX_OUTPUT_TOKENS } from "./gemini-budget.js";
import type { Intent } from "./types.js";

const selectedIds = [1, 9, 13];
const intents = JSON.parse(readFileSync("data/intents/intents.json", "utf8")) as Intent[];
const selected = selectedIds.map(id => {
  const intent = intents.find(item => item.id === id);
  if (!intent) throw new Error("Selected intent not found");
  return intent;
});
const config = loadGenieConfig();
const guard = new GeminiBudgetGuard(config.GEMINI_MODEL);
const worstCaseUsd = selected.length * 2 * costNanoUsd(MAX_INPUT_TOKENS, MAX_OUTPUT_TOKENS) / 1e9;
console.log(JSON.stringify({
  model: config.GEMINI_MODEL,
  selectedIntentIds: selected.map(intent => intent.id),
  maxStepsPerIntent: 2,
  retries: 0,
  maxOutputTokensPerCall: MAX_OUTPUT_TOKENS,
  maxInputTokensPerCall: MAX_INPUT_TOKENS,
  worstCaseUsd,
  capUsd: 1,
}, null, 2));
try {
  guard.assertPlan(selected.length, 2);
  console.log("Budget preflight passed. No API calls made by preflight.");
} catch {
  console.log("Budget preflight blocked. No API calls made.");
  process.exitCode = 2;
}