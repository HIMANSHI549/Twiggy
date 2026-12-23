import { createGoogleGenerativeAI } from "@ai-sdk/google";
import {
  streamText,
  stepCountIs,
  type ModelMessage,
  type StreamTextResult,
  type ToolSet,
} from "ai";
import type { GenieConfig } from "../config/env.js";
import { GENIE_SYSTEM_PROMPT } from "../agent/system-prompt.js";

export type GeminiStreamResult = StreamTextResult<ToolSet, never>;

export interface GeminiStreamOptions {
  messages: ModelMessage[];
  tools: ToolSet;
  abortSignal?: AbortSignal;
}

export interface GeminiStreamRunner {
  stream(options: GeminiStreamOptions): GeminiStreamResult;
}

export class GeminiConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GeminiConfigurationError";
  }
}

export class AiService implements GeminiStreamRunner {
  constructor(
    private readonly config: GenieConfig,
    private readonly streamRunner: typeof streamText = streamText,
  ) {}

  createGeminiModel() {
    if (!this.config.GEMINI_API_KEY) {
      throw new GeminiConfigurationError("Gemini API key is not configured.");
    }
    const google = createGoogleGenerativeAI({
      apiKey: this.config.GEMINI_API_KEY,
    });
    return google(this.config.GEMINI_MODEL);
  }

  stream(options: GeminiStreamOptions): GeminiStreamResult {
    const model = this.createGeminiModel();
    return this.streamRunner({
      model,
      system: GENIE_SYSTEM_PROMPT,
      messages: options.messages,
      tools: options.tools,
      stopWhen: stepCountIs(8),
      maxRetries: 2,
      maxOutputTokens: 1200,
      timeout: {
        totalMs: this.config.GENIE_REQUEST_TIMEOUT_MS,
        chunkMs: 10000,
      },
      abortSignal: options.abortSignal,
    });
  }
}
