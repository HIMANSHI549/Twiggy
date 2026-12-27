import request from "supertest";
import { describe, expect, it } from "vitest";
import { createGenieApp } from "../src/app.js";
import type { McpClient } from "../src/mcp/mcp-client.js";

describe("stream lifecycle", () => {
  it("keeps the provider running after the request body has been read", async () => {
    const aiService = {
      stream: ({ abortSignal }: { abortSignal?: AbortSignal }) => ({
        fullStream: (async function* () {
          await new Promise(resolve => setTimeout(resolve, 80));
          if (abortSignal?.aborted) return;
          yield { type: "text-delta", text: "Dosa options are available." };
        })(),
      }) as never,
    };
    const mcpClient = { discoverTools: async () => [] } as unknown as McpClient;
    const response = await request(createGenieApp({ aiService, mcpClient }))
      .post("/api/genie/chat").set("Authorization", "Bearer test-token")
      .send({ messages: [{ role: "user", content: "I want to eat dosa under 500." }] });
    expect(response.text).toContain("Dosa options are available.");
    expect(response.text).not.toContain("GEMINI_EMPTY_RESPONSE");
  });
});
