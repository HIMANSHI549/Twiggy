/**
 * Conservative, model-specific evaluation reservations. Prices are standard
 * paid-tier USD per million tokens, without cache discounts.
 * https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite#pricing
 */
export const EVAL_MODEL = "gemini-3.5-flash-lite";
export const MAX_OUTPUT_TOKENS = 1200;
export const MAX_INPUT_TOKENS = 1_048_576;
export const CAP_USD = 1;
export const INPUT_USD_PER_MILLION = 0.30;
export const OUTPUT_USD_PER_MILLION = 2.50;

// Integer nanodollars avoid rounding down at the budget boundary.
export function costNanoUsd(input: number, output: number): number {
  if (!Number.isSafeInteger(input) || input < 0 ||
      !Number.isSafeInteger(output) || output < 0) {
    throw new Error("Token counts must be nonnegative safe integers");
  }
  const cost = input * 300 + output * 2500;
  if (!Number.isSafeInteger(cost)) throw new Error("Cost is outside the supported range");
  return cost;
}

export class GeminiBudgetGuard {
  private reservedNanoUsd = 0;
  private calls = 0;
  private readonly usage: Array<{ inputTokens: number; outputTokens: number }> = [];
  private readonly reservation = costNanoUsd(MAX_INPUT_TOKENS, MAX_OUTPUT_TOKENS);

  constructor(private readonly model: string) {
    if (model !== EVAL_MODEL) throw new Error("No verified price bound for this model");
  }

  assertPlan(intents: number, steps: number): number {
    if (!Number.isSafeInteger(intents) || intents < 1 ||
        !Number.isSafeInteger(steps) || steps < 1 || steps > 2) {
      throw new Error("Invalid bounded evaluation plan");
    }
    const total = intents * steps * this.reservation;
    if (!Number.isSafeInteger(total) || total > CAP_USD * 1e9) {
      throw new Error("Worst-case evaluation reservation exceeds $1");
    }
    return total / 1e9;
  }

  // Reserve before dispatch. Failed or interrupted requests retain their full
  // reservation because their billed usage may be unavailable.
  reserveCall(): void {
    if (this.calls >= 6 || this.reservedNanoUsd + this.reservation > CAP_USD * 1e9) {
      throw new Error("Gemini budget reservation exhausted");
    }
    this.reservedNanoUsd += this.reservation;
    this.calls++;
  }

  recordUsage(inputTokens: number, outputTokens: number): void {
    if (this.usage.length >= this.calls ||
        inputTokens > MAX_INPUT_TOKENS || outputTokens > MAX_OUTPUT_TOKENS) {
      throw new Error("Provider usage exceeds the reserved bounds");
    }
    costNanoUsd(inputTokens, outputTokens);
    this.usage.push({ inputTokens, outputTokens });
  }

  snapshot() {
    return {
      calls: this.calls,
      reservedUsd: this.reservedNanoUsd / 1e9,
      usage: [...this.usage],
      estimatedUsageUsd: this.usage.reduce(
        (sum, u) => sum + costNanoUsd(u.inputTokens, u.outputTokens), 0,
      ) / 1e9,
    };
  }

  // Use only as the Google SDK fetch implementation for this evaluation.
  wrapFetch(fetchImpl: typeof fetch): typeof fetch {
    return async (input, init) => {
      const url = new URL(typeof input === "string" || input instanceof URL
        ? input : input.url);
      const expected = "/v1beta/models/" + this.model + ":streamGenerateContent";
      if (url.protocol !== "https:" || url.hostname !== "generativelanguage.googleapis.com" ||
          url.pathname !== expected || typeof init?.body !== "string") {
        throw new Error("Unexpected Gemini request");
      }
      const body = JSON.parse(init.body);
      if (body.generationConfig?.maxOutputTokens !== MAX_OUTPUT_TOKENS) {
        throw new Error("Gemini output limit is required");
      }
      this.reserveCall();
      return fetchImpl(input, { ...init, redirect: "error" });
    };
  }
}