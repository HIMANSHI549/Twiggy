import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatInterface } from "@/components/chat/chat-interface";
import { genieChatRequestSchema, GENIE_MAX_CHAT_MESSAGES } from "@/lib/genie-schemas";

const id = "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896";
const encodeEvent = (event: object) =>
  "event: " + ("type" in event && event.type === "done" ? "genie.done" : "genie.message") +
  "\ndata: " + JSON.stringify(event) + "\n\n";

afterEach(() => vi.unstubAllGlobals());

describe("Genie chat progress and history", () => {
  it("submits the most recent messages when the conversation exceeds the limit", async () => {
    let turn = 0;
    const fetchMock = vi.fn(async (_url: string, _options: RequestInit) => {
      turn++;
      return new Response(
        encodeEvent({ type: "status", status: "streaming", conversationId: id }) +
        encodeEvent({ type: "text", text: "Reply " + turn }) +
        encodeEvent({ type: "done", conversationId: id }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<ChatInterface userName="Test User" />);
    const input = screen.getByPlaceholderText(/Ask Genie about food/);
    const send = screen.getByRole("button", { name: "Send message" });
    for (let i = 1; i <= 12; i++) {
      fireEvent.change(input, { target: { value: "Question " + i } });
      fireEvent.click(send);
      await screen.findByText("Reply " + i);
      await waitFor(() => expect(send).toBeDisabled());
    }
    const request = JSON.parse(String(fetchMock.mock.calls[11][1].body));
    expect(genieChatRequestSchema.safeParse(request).success).toBe(true);
    expect(request.messages.length).toBeLessThanOrEqual(GENIE_MAX_CHAT_MESSAGES);
    expect(request.messages[0]).toEqual({ role: "user", content: "Question 3" });
    expect(request.messages.at(-1)).toEqual({ role: "user", content: "Question 12" });
    expect(request.messages[0].content).not.toBe("Question 1");
  });

  it("shows input-start and started as progress until the tool completes", async () => {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({ start(c) { controller = c; } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(stream)));
    render(<ChatInterface userName="Test User" />);
    fireEvent.change(screen.getByPlaceholderText(/Ask Genie about food/), {
      target: { value: "Find restaurants" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    controller.enqueue(encoder.encode(encodeEvent({
      type: "tool-status", status: "input-start", toolName: "search_restaurants",
    })));
    expect(await screen.findByText(/Searching restaurants/)).toBeInTheDocument();
    expect(screen.queryByText("search_restaurants failed")).not.toBeInTheDocument();
    controller.enqueue(encoder.encode(encodeEvent({
      type: "tool-status", status: "started", toolName: "search_restaurants",
    })));
    controller.enqueue(encoder.encode(
      encodeEvent({ type: "tool-result", toolName: "search_restaurants", output: { data: [] } }) +
      encodeEvent({ type: "text", text: "No matches." }) +
      encodeEvent({ type: "done", conversationId: id }),
    ));
    controller.close();
    expect(await screen.findByText("No matches.")).toBeInTheDocument();
    expect(screen.queryByText("search_restaurants failed")).not.toBeInTheDocument();
  });
});
