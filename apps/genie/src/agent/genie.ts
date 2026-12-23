import type { ModelMessage, ToolSet } from "ai";
import type { GeminiStreamRunner } from "../services/ai-service.js";

export interface GenieStreamOptions {
  messages: ModelMessage[];
  tools: ToolSet;
  abortSignal?: AbortSignal;
}

export class GenieAgent {
  constructor(private readonly aiService: GeminiStreamRunner) {}

  stream(options: GenieStreamOptions) {
    return this.aiService.stream(options);
  }
}
