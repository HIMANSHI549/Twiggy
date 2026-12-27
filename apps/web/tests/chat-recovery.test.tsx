import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChatInterface } from "@/components/chat/chat-interface";

function response(events: object[]) {
  return new Response(events.map(event => {
    const name = "type" in event && event.type === "done" ? "genie.done" : "genie.message";
    return `event: ${name}\ndata: ${JSON.stringify(event)}\n\n`;
  }).join(""), { headers: { "Content-Type": "text/event-stream" } });
}
afterEach(() => vi.unstubAllGlobals());

describe("chat recovery", () => {
  it("shows the error without an empty assistant bubble and renders a successful retry", async () => {
    const id = "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896";
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(response([
        { type: "error", code: "GEMINI_EMPTY_RESPONSE", message: "Genie returned no reply." },
        { type: "done", conversationId: id },
      ]))
      .mockResolvedValueOnce(response([
        { type: "text", text: "Here is the menu." },
        { type: "done", conversationId: id },
      ])));
    render(<ChatInterface userName="Test User" />);
    fireEvent.change(screen.getByPlaceholderText(/Ask Genie about food/), { target: { value: "Show me the menu." } });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByText("Genie returned no reply.")).toBeInTheDocument();
    expect(document.querySelectorAll(".justify-start")).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Here is the menu.")).toBeInTheDocument();
  });
});
