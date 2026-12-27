import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { streamText, stepCountIs } from "ai";
import type { GenieConfig } from "../../apps/genie/src/config/env.js";
import type { GeminiStreamOptions, GeminiStreamRunner } from "../../apps/genie/src/services/ai-service.js";
import { GENIE_SYSTEM_PROMPT } from "../../apps/genie/src/agent/system-prompt.js";
import { GeminiBudgetGuard, MAX_OUTPUT_TOKENS } from "./gemini-budget.js";

// Evaluation-only runner. The production Genie configuration is unchanged.
export class BoundedEvaluationAi implements GeminiStreamRunner {
  constructor(private readonly config: GenieConfig, private readonly guard: GeminiBudgetGuard) {}

  stream(options: GeminiStreamOptions) {
    if (!this.config.GEMINI_API_KEY) throw new Error("Gemini is not configured");
    const google = createGoogleGenerativeAI({
      apiKey: this.config.GEMINI_API_KEY,
      fetch: this.guard.wrapFetch(globalThis.fetch),
    });
    return streamText({
      model: google(this.config.GEMINI_MODEL),
      system: GENIE_SYSTEM_PROMPT,
      messages: options.messages,
      tools: options.tools,
      stopWhen: stepCountIs(2),
      maxRetries: 0,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      abortSignal: options.abortSignal,
      timeout: { totalMs: this.config.GENIE_REQUEST_TIMEOUT_MS, chunkMs: 10000 },
      onStepFinish: ({ usage }) => {
        if (usage.inputTokens === undefined || usage.outputTokens === undefined) {
          throw new Error("Provider token usage unavailable");
        }
        this.guard.recordUsage(usage.inputTokens, usage.outputTokens);
      },
    });
  }
}