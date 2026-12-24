import "server-only";

const confirmationIdPattern =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi;

function redactConfirmationIds(value: unknown): unknown {
  if (typeof value === "string") {
    return value.replace(confirmationIdPattern, "[REDACTED]");
  }
  if (Array.isArray(value)) {
    return value.map(redactConfirmationIds);
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => key !== "confirmationId")
        .map(([key, item]) => [
          key,
          key === "conversationId"
            ? item
            : redactConfirmationIds(item),
        ]),
    );
  }
  return value;
}

function transformBlock(block: string): string {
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
    return "";
  }

  try {
    const payload = redactConfirmationIds(JSON.parse(data));
    return `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  } catch {
    return (
      "event: genie.message\n" +
      "data: " +
      JSON.stringify({
        type: "error",
        code: "GENIE_STREAM_INVALID",
        message: "The Genie stream was invalid.",
      }) +
      "\n\n"
    );
  }
}

export function redactGenieSseStream(
  stream: ReadableStream<Uint8Array>,
): ReadableStream<Uint8Array> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        if (buffer.trim()) {
          const transformed = transformBlock(buffer);
          if (transformed) controller.enqueue(encoder.encode(transformed));
        }
        controller.close();
        return;
      }
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        const transformed = transformBlock(block);
        if (transformed) controller.enqueue(encoder.encode(transformed));
      }
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
}
