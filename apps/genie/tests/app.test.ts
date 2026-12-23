import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createGenieApp } from "../src/app.js";
import { loadGenieConfig } from "../src/config/env.js";
import type { GeminiStreamRunner } from "../src/services/ai-service.js";
import type { McpClient } from "../src/mcp/mcp-client.js";
import { ConversationManager } from "../src/agent/conversation.js";

const fakeAiService: GeminiStreamRunner = {
  stream: () => ({
    fullStream: (async function* () {
      yield { type: "text-delta", id: "text", text: "Hello from Genie" };
    })(),
  }) as never,
};

const fakeMcpClient = {
  discoverTools: async () => [],
  callTool: async () => ({ content: [], structuredContent: { data: {} } }),
} as unknown as McpClient;

const app = createGenieApp({
  aiService: fakeAiService,
  mcpClient: fakeMcpClient,
});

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

describe("Genie initial service", () => {
  it("returns a health response", async () => {
    const response = await request(app).get("/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it("requires a bearer token for chat", async () => {
    const missing = await request(app)
      .post("/api/genie/chat")
      .send({ messages: [{ role: "user", content: "Hello" }] });
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe("UNAUTHENTICATED");

    const malformed = await request(app)
      .post("/api/genie/chat")
      .set("Authorization", "Basic abc")
      .send({ messages: [{ role: "user", content: "Hello" }] });
    expect(malformed.status).toBe(401);
  });

  it("streams a documented SSE response without exposing the bearer token", async () => {
    const token = "test-token";
    const response = await request(app)
      .post("/api/genie/chat")
      .set("Authorization", `Bearer ${token}`)
      .send({ messages: [{ role: "user", content: "Hello" }] });

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("text/event-stream");
    expect(response.text).not.toContain(token);

    const events = parseSse(response.text);
    expect(events.map((event) => event.event)).toEqual([
      "genie.message",
      "genie.message",
      "genie.message",
      "genie.done",
    ]);
    expect(events[0]?.data).toEqual({ type: "status", status: "ready" });
    expect(events[1]?.data).toMatchObject({ type: "status", status: "streaming" });
    expect(events[2]?.data).toEqual({ type: "text", text: "Hello from Genie" });
    expect(events[3]?.data).toMatchObject({ type: "done" });
  });

  it("rejects invalid chat requests", async () => {
    const response = await request(app)
      .post("/api/genie/chat")
      .set("Authorization", "Bearer test-token")
      .send({ messages: [] });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("INVALID_REQUEST");
  });

  it("maps Gemini failures to safe SSE error events", async () => {
    const failingAiService: GeminiStreamRunner = {
      stream: () => {
        throw new Error("429 resource exhausted");
      },
    };
    const failingApp = createGenieApp({
      aiService: failingAiService,
      mcpClient: fakeMcpClient,
    });

    const response = await request(failingApp)
      .post("/api/genie/chat")
      .set("Authorization", "Bearer test-token")
      .send({ messages: [{ role: "user", content: "Hello" }] });

    const events = parseSse(response.text);
    expect(events.find((event) => event.data.type === "error")?.data).toEqual({
      type: "error",
      code: "GEMINI_RATE_LIMITED",
      message: "Gemini is busy. Please try again shortly.",
    });
    expect(response.text).not.toContain("resource exhausted");
  });

  it("maps malformed Gemini responses to safe SSE errors", async () => {
    const malformedAiService: GeminiStreamRunner = {
      stream: () => ({
        fullStream: (async function* () {
          yield { type: "error", error: new Error("malformed JSON response") };
        })(),
      }) as never,
    };
    const malformedApp = createGenieApp({
      aiService: malformedAiService,
      mcpClient: fakeMcpClient,
    });
    const response = await request(malformedApp)
      .post("/api/genie/chat")
      .set("Authorization", "Bearer test-token")
      .send({ messages: [{ role: "user", content: "Hello" }] });
    const events = parseSse(response.text);
    expect(events.find((event) => event.data.type === "error")?.data).toEqual({
      type: "error",
      code: "GEMINI_INVALID_RESPONSE",
      message: "Gemini returned an invalid response.",
    });
  });

  it("requires explicit application confirmation and uses only the stored preview", async () => {
    const conversations = new ConversationManager(20, 60000);
    const conversation = conversations.prepare("Bearer test-token", undefined, [
      { role: "user", content: "Place my order" },
    ]);
    conversations.recordPreview("Bearer test-token", conversation.conversationId, {
      data: {
        confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
        expiresAt: "2099-01-01T00:00:00.000Z",
        total: 343,
        requiresAdditionalConfirmation: false,
      },
    });
    const callTool = vi.fn().mockResolvedValue({
      content: [],
      structuredContent: { data: { orderId: "order-test" } },
    });
    const confirmationApp = createGenieApp({
      aiService: fakeAiService,
      mcpClient: {
        callTool,
      } as unknown as McpClient,
      conversations,
    });

    const response = await request(confirmationApp)
      .post("/api/genie/orders/confirm")
      .set("Authorization", "Bearer test-token")
      .send({
        conversationId: conversation.conversationId,
        confirmed: true,
      });

    expect(response.status).toBe(200);
    expect(callTool).toHaveBeenCalledWith("Bearer test-token", {
      name: "place_order",
      arguments: {
        confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
        additionalHighValueConfirmation: false,
      },
    });
  });

  it("validates environment values", () => {
    expect(loadGenieConfig({
      GENIE_PORT: "4002",
      MCP_SERVER_URL: "http://localhost:4001/mcp",
      GEMINI_MODEL: "gemini-2.5-flash",
      MCP_REQUEST_TIMEOUT_MS: "30000",
      GENIE_CONVERSATION_TTL_MS: "1800000",
    })).toMatchObject({
      GENIE_PORT: 4002,
      MCP_SERVER_URL: "http://localhost:4001/mcp",
      GEMINI_MODEL: "gemini-2.5-flash",
      MCP_REQUEST_TIMEOUT_MS: 30000,
      GENIE_CONVERSATION_TTL_MS: 1800000,
    });

    expect(() => loadGenieConfig({
      GENIE_PORT: "not-a-port",
      MCP_SERVER_URL: "not-a-url",
    })).toThrow();
  });
});
