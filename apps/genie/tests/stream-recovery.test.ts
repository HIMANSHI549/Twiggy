import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createGenieApp } from "../src/app.js";
import type { GeminiStreamRunner } from "../src/services/ai-service.js";
import type { McpClient } from "../src/mcp/mcp-client.js";

const mcpClient = { discoverTools: async () => [] } as unknown as McpClient;
function streamOf(...parts: object[]) {
  return { fullStream: (async function* () { yield* parts; })() } as never;
}
afterEach(() => vi.restoreAllMocks());

describe("Genie stream recovery", () => {
  it("reports an empty response instead of completing silently", async () => {
    const aiService: GeminiStreamRunner = { stream: () => streamOf({ type: "finish", finishReason: "stop" }) };
    const response = await request(createGenieApp({ aiService, mcpClient }))
      .post("/api/genie/chat").set("Authorization", "Bearer test-token")
      .send({ messages: [{ role: "user", content: "Kachori." }] });
    expect(response.text).toContain("GEMINI_EMPTY_RESPONSE");
    expect(response.text).toContain('"status":"error"');
  });

  it("reports a provider failure and accepts a subsequent successful request", async () => {
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    const stream = vi.fn()
      .mockReturnValueOnce(streamOf({ type: "error", error: Object.assign(new Error("Service unavailable"), { statusCode: 503 }) }))
      .mockReturnValueOnce(streamOf({ type: "text-delta", text: "Here is the menu." }));
    const app = createGenieApp({ aiService: { stream }, mcpClient });
    const send = () => request(app).post("/api/genie/chat").set("Authorization", "Bearer test-token")
      .send({ messages: [{ role: "user", content: "Show me the menu." }] });
    const failed = await send();
    expect(failed.text).toContain('"type":"error"');
    expect(warning).toHaveBeenCalledWith("Genie provider failure", { code: "GEMINI_API_FAILURE", statusCode: 503 });
    const recovered = await send();
    expect(recovered.text).toContain("Here is the menu.");
    expect(recovered.text).toContain('"status":"completed"');
  });
});
