export type GenieMessageEvent =
  | { type: "status"; status: "ready" }
  | { type: "status"; status: "streaming"; conversationId: string }
  | { type: "text"; text: string }
  | { type: "tool-status"; status: "started" | "failed"; toolName: string }
  | { type: "tool-result"; toolName: string; output: unknown }
  | { type: "error"; code: string; message: string };

export type GenieDoneEvent = {
  type: "done";
  conversationId: string;
};

export type GenieEvent = GenieMessageEvent | GenieDoneEvent;

export function parseGenieSseBlock(block: string): GenieEvent | null {
  const lines = block.split(/\r?\n/);
  let eventName = "";
  let data = "";
  for (const line of lines) {
    if (line.startsWith("event:")) {
      eventName = line.slice("event:".length).trim();
    } else if (line.startsWith("data:")) {
      data += line.slice("data:".length).trim();
    }
  }
  if (
    !data ||
    (eventName !== "genie.message" && eventName !== "genie.done")
  ) {
    return null;
  }
  try {
    return JSON.parse(data) as GenieEvent;
  } catch {
    return null;
  }
}

export async function parseGenieSseStream(
  stream: ReadableStream<Uint8Array>,
  onEvent: (event: GenieEvent) => void,
): Promise<boolean> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let sawDone = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        const event = parseGenieSseBlock(block);
        if (!event) continue;
        onEvent(event);
        if (event.type === "done") sawDone = true;
      }
    }
    buffer += decoder.decode();
    if (buffer.trim()) {
      const event = parseGenieSseBlock(buffer);
      if (event) {
        onEvent(event);
        if (event.type === "done") sawDone = true;
      }
    }
    return sawDone;
  } finally {
    reader.releaseLock();
  }
}
