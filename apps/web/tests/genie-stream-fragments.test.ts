import { describe, expect, it } from "vitest";
import { redactGenieSseStream } from "@/lib/genie-sse-server";

async function forward(chunks: string[]) {
  const encoder = new TextEncoder();
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
      controller.close();
    },
  });
  return new Response(redactGenieSseStream(source)).text();
}

const frame = (text: string) =>
  "event: genie.message\ndata: " + JSON.stringify({ type: "text", text }) + "\n\n";

describe("Genie SSE forwarding", () => {
  it("buffers a frame split across multiple chunks", async () => {
    const event = frame("Hello");
    expect(await forward([event.slice(0, 8), event.slice(8, 24), event.slice(24)]))
      .toBe(event);
  });

  it("handles delimiters split between chunks", async () => {
    const event = frame("Hello").replaceAll("\n", "\r\n");
    expect(await forward([event.slice(0, -3), event.slice(-3, -1), event.slice(-1)]))
      .toBe(frame("Hello"));
  });

  it("forwards multiple events and retains a partial next event", async () => {
    const first = frame("One");
    const second = frame("Two");
    const third = frame("Three");
    expect(await forward([first + second + third.slice(0, 12), third.slice(12)]))
      .toBe(first + second + third);
  });
});

describe("Genie SSE end of stream", () => {
  it("forwards a complete event with its delimiter", async () => {
    expect(await forward([frame("Complete")])).toBe(frame("Complete"));
  });

  it("discards valid JSON without the terminating delimiter", async () => {
    expect(await forward([frame("Unfinished").slice(0, -2)])).toBe("");
  });

  it("discards truncated JSON and incomplete headers at EOF", async () => {
    expect(await forward(['event: genie.message\ndata: {"type":"text"'])).toBe("");
    expect(await forward(["event: genie."])).toBe("");
  });

  it("never forwards a truncated done event as completion", async () => {
    const done = 'event: genie.done\ndata: {"type":"done","conversationId":"example"}';
    expect(await forward([frame("Before"), done])).toBe(frame("Before"));
    expect(await forward([done.slice(0, -3)])).toBe("");
  });
});
