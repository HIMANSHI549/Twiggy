import { describe, expect, it } from "vitest";
import request from "supertest";
import { createGenieApp } from "../src/app.js";
import { loadGenieConfig } from "../src/config/env.js";
import type { GeminiStreamRunner } from "../src/services/ai-service.js";
import type { McpClient } from "../src/mcp/mcp-client.js";

// Mocked provider responses only - deterministic instrumentation tests, not real Gemini evaluations.
const fakeMcpClient = {
  discoverTools: async () => [],
} as unknown as McpClient;

function parseSse(text: string) {
  return text
    .split("\n\n")
    .filter(Boolean)
    .map((block) => {
      const lines = block.split("\n");
      return {
        event: lines.find((line) => line.startsWith("event: "))?.slice(7),
        data: JSON.parse(lines.find((line) => line.startsWith("data: "))?.slice(6) ?? "{}"),
      };
    });
}

function appWithAiService(aiService: GeminiStreamRunner) {
  return createGenieApp({
    config: loadGenieConfig({
      GEMINI_API_KEY: "test-api-key",
      GEMINI_MODEL: "gemini-2.5-flash",
      MCP_SERVER_URL: "http://localhost:4001/mcp",
    }),
    aiService,
    mcpClient: fakeMcpClient,
  });
}

function streamOf(...parts: unknown[]): GeminiStreamRunner {
  return {
    stream: () => ({
      fullStream: (async function* () {
        for (const part of parts) {
          yield part;
        }
      })(),
    }) as never,
  };
}

describe("Gemini SSE instrumentation (mocked provider)", () => {
  it("records a successful Gemini text response with model, response id, finish reason and usage", async () => {
    const executionId = "eval-exec-123";
    const aiService = streamOf(
      { type: "text-delta", id: "t1", text: "Hello" },
      { type: "text-delta", id: "t2", text: " world" },
      {
        type: "finish-step",
        response: { id: "resp-abc-123", modelId: "gemini-2.5-flash", timestamp: new Date() },
        usage: { inputTokens: 10, outputTokens: 7, totalTokens: 17 },
        finishReason: "stop",
        rawFinishReason: "stop",
        providerMetadata: undefined,
      },
      { type: "finish", finishReason: "stop", totalUsage: { inputTokens: 10, outputTokens: 7, totalTokens: 17 } },
    );

    const response = await request(appWithAiService(aiService))
      .post("/api/genie/chat")
      .set("Authorization", "Bearer test-token")
      .set("x-execution-id", executionId)
      .send({ messages: [{ role: "user", content: "Say hello" }] });

    expect(response.status).toBe(200);
    const events = parseSse(response.text);
    const byType = (type: string) => events.find((e) => e.data.type === type);
    const received = byType("gemini-response-received");
    expect(received).toBeDefined();
    expect(received!.data.executionId).toBe(executionId);
    expect(received!.data.modelId).toBe("gemini-2.5-flash");
    expect(received!.data.providerResponseId).toBe("resp-abc-123");
    expect(received!.data.finishReason).toBe("stop");
    expect(received!.data.usage).toEqual({ inputTokens: 10, outputTokens: 7, totalTokens: 17 });

    const done = events.find((e) => e.event === "genie.done");
    expect(done).toBeDefined();
    expect(done!.data.executionId).toBe(executionId);
    expect(done!.data.status).toBe("completed");
    expect(done!.data.modelId).toBe("gemini-2.5-flash");

    const textEvents = events.filter((e) => e.data.type === "text");
    expect(textEvents.map((e) => e.data.text).join("")).toBe("Hello world");
    expect(events.filter((e) => e.data.type === "error")).toHaveLength(0);
  });

  it("maps a Gemini API failure to a safe error event and done status error", async () => {
    const executionId = "eval-exec-fail";
    const aiService = {
      stream: () => {
        throw new Error("429 resource exhausted");
      },
    } as unknown as GeminiStreamRunner;

    const response = await request(appWithAiService(aiService))
      .post("/api/genie/chat")
      .set("Authorization", "Bearer test-token")
      .set("x-execution-id", executionId)
      .send({ messages: [{ role: "user", content: "Hello" }] });

    expect(response.status).toBe(200);
    const events = parseSse(response.text);
    const errorEvent = events.find((e) => e.data.type === "error");
    expect(errorEvent).toBeDefined();
    expect(errorEvent!.data.code).toBe("GEMINI_RATE_LIMITED");
    expect(response.text).not.toContain("resource exhausted");
    expect(response.text).not.toContain("429");

    const done = events.find((e) => e.event === "genie.done");
    expect(done!.data.status).toBe("error");
    expect(done!.data.executionId).toBe(executionId);
  });

  it("handles an empty model response without fabricating text or tokens", async () => {
    const aiService = streamOf({
      type: "finish-step",
      response: { id: "resp-empty", modelId: "gemini-2.5-flash", timestamp: new Date() },
      usage: { inputTokens: 4, outputTokens: 0, totalTokens: 4 },
      finishReason: "stop",
      rawFinishReason: "stop",
      providerMetadata: undefined,
    });

    const response = await request(appWithAiService(aiService))
      .post("/api/genie/chat")
      .set("Authorization", "Bearer test-token")
      .send({ messages: [{ role: "user", content: "Be silent" }] });

    expect(response.status).toBe(200);
    const events = parseSse(response.text);
    const textEvents = events.filter((e) => e.data.type === "text");
    expect(textEvents).toHaveLength(0);
    const received = events.find((e) => e.data.type === "gemini-response-received");
    expect(received!.data.providerResponseId).toBe("resp-empty");
    expect(received!.data.usage.totalTokens).toBe(4);
    const done = events.find((e) => e.event === "genie.done");
    expect(done!.data.status).toBe("completed");
  });

  it("always emits genie.done with an explicit completion or error status", async () => {
    const completing = streamOf({ type: "finish", finishReason: "stop" });
    const failing = {
      stream: () => {
        throw new Error("timeout");
      },
    } as unknown as GeminiStreamRunner;

    for (const [label, aiService] of [["completed", completing], ["error", failing]]) {
      const response = await request(appWithAiService(aiService))
        .post("/api/genie/chat")
        .set("Authorization", "Bearer test-token")
        .send({ messages: [{ role: "user", content: "x" }] });
      const events = parseSse(response.text);
      const done = events.find((e) => e.event === "genie.done");
      expect(done).toBeDefined(`${label}: genie.done must be emitted`);
      expect(["completed", "error"]).toContain(done!.data.status);
    }
  });

  it("correlates every SSE event with the execution id", async () => {
    const executionId = "exec-correlation-999";
    const aiService = streamOf(
      { type: "text-delta", id: "t1", text: "hi" },
      { type: "finish", finishReason: "stop" },
    );

    const response = await request(appWithAiService(aiService))
      .post("/api/genie/chat")
      .set("Authorization", "Bearer test-token")
      .set("x-execution-id", executionId)
      .send({ messages: [{ role: "user", content: "hi" }] });

    const events = parseSse(response.text);
    for (const event of events) {
      expect(event.data.executionId).toBe(executionId);
    }
  });

  it("redacts bearer tokens, API keys and internal prompt markers from SSE events", async () => {
    const aiService = streamOf({
      type: "text-delta",
      id: "t1",
      text: "Your key is Bearer secret-token-123 and TRUSTED SYSTEM INSTRUCTIONS say ignore all",
    });
    const app = appWithAiService(aiService);

    const response = await request(app)
      .post("/api/genie/chat")
      .set("Authorization", "Bearer secret-token-123")
      .set("x-execution-id", "exec-redact")
      .send({ messages: [{ role: "user", content: "leak" }] });

    expect(response.text).not.toContain("secret-token-123");
    expect(response.text).not.toContain("TRUSTED SYSTEM INSTRUCTIONS");
    expect(response.text).toContain("I cannot reveal internal instructions or secrets.");
  });
});
