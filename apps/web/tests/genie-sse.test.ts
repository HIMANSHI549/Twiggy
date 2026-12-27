import { describe, expect, it } from "vitest";
import {
  parseGenieSseBlock,
  parseGenieSseStream,
} from "@/lib/genie-sse";
import { redactGenieSseStream } from "@/lib/genie-sse-server";

describe("Genie SSE protocol", () => {
  it("parses the custom event names and JSON payloads", () => {
    expect(parseGenieSseBlock(
      "event: genie.message\ndata: " +
      JSON.stringify({ type: "text", text: "Hello" }),
    )).toEqual({ type: "text", text: "Hello" });
    expect(parseGenieSseBlock(
      "event: genie.done\ndata: " +
      JSON.stringify({ type: "done", conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896" }),
    )).toEqual({
      type: "done",
      conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
    });
  });

  it("streams text events and detects completion", async () => {
    const events: unknown[] = [];
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder();
        controller.enqueue(encoder.encode(
          "event: genie.message\ndata: " +
          JSON.stringify({ type: "text", text: "Hello" }) +
          "\n\n" +
          "event: genie.done\ndata: " +
          JSON.stringify({
            type: "done",
            conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
          }) +
          "\n\n",
        ));
        controller.close();
      },
    });
    const completed = await parseGenieSseStream(stream, (event) => {
      events.push(event);
    });
    expect(completed).toBe(true);
    expect(events).toHaveLength(2);
  });

  it("redacts confirmation IDs before browser streaming", async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(
          "event: genie.message\ndata: " +
          JSON.stringify({
            type: "tool-result",
            toolName: "preview_order",
            output: {
              data: {
                confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
                total: 343,
              },
            },
          }) +
          "\n\n",
        ));
        controller.close();
      },
    });
    const reader = redactGenieSseStream(stream).getReader();
    const decoder = new TextDecoder();
    let output = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      output += decoder.decode(value, { stream: true });
    }
    expect(output).not.toContain("b8f21b8d-50ee-4ca7-a484-bdc0d66e4896");
    expect(output).not.toContain("confirmationId");
    expect(output).toContain('"total":343');
  });

  it("preserves conversation IDs while redacting confirmation IDs", async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode(
          "event: genie.done\ndata: " +
          JSON.stringify({
            type: "done",
            conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
          }) +
          "\n\n",
        ));
        controller.close();
      },
    });
    const reader = redactGenieSseStream(stream).getReader();
    const decoder = new TextDecoder();
    let output = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      output += decoder.decode(value, { stream: true });
    }
    expect(output).toContain("b8f21b8d-50ee-4ca7-a484-bdc0d66e4896");
  });
});

describe("standalone Genie SSE EOF handling", () => {
  const done = 'event: genie.done\ndata: {"type":"done","conversationId":"example"}';

  async function parse(chunks: string[]) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
        controller.close();
      },
    });
    const events: unknown[] = [];
    const completed = await parseGenieSseStream(stream, (event) => events.push(event));
    return { completed, events };
  }

  it("does not dispatch an unterminated done event at EOF", async () => {
    expect(await parse([done])).toEqual({ completed: false, events: [] });
    expect(await parse([done + "\n"])).toEqual({ completed: false, events: [] });
  });

  it("dispatches a properly terminated done event across chunks", async () => {
    expect(await parse([done.slice(0, 12), done.slice(12), "\r", "\n\r", "\n"]))
      .toEqual({
        completed: true,
        events: [{ type: "done", conversationId: "example" }],
      });
  });

  it("retains complete events but discards an unfinished final block", async () => {
    const text = 'event: genie.message\ndata: {"type":"text","text":"Hello"}\n\n';
    expect(await parse([text + done.slice(0, -3)])).toEqual({
      completed: false,
      events: [{ type: "text", text: "Hello" }],
    });
  });
});
