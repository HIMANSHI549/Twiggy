import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ChatInterface } from "@/components/chat/chat-interface";

function sseResponse(events: unknown[]): Response {
  const text = events.map((event) => {
    const type = event as { type?: string };
    const eventName =
      type.type === "done" ? "genie.done" : "genie.message";
    return `event: ${eventName}\ndata: ${JSON.stringify(event)}\n\n`;
  }).join("");
  return new Response(text, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

describe("ChatInterface", () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders the welcome state and example prompts", () => {
    render(<ChatInterface userName="Test User" />);
    expect(screen.getByText("What can I help you find?")).toBeInTheDocument();
    expect(screen.getByText("Find vegetarian restaurants in Bengaluru")).toBeInTheDocument();
  });

  it("streams incremental text and handles tool events", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(sseResponse([
      { type: "status", status: "streaming", conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896" },
      { type: "tool-status", status: "started", toolName: "search_restaurants" },
      {
        type: "tool-result",
        toolName: "search_restaurants",
        output: { data: [{ id: "R001" }, { id: "R002" }] },
      },
      { type: "text", text: "I found " },
      { type: "text", text: "two restaurants." },
      { type: "done", conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896" },
    ])));
    render(<ChatInterface userName="Test User" />);
    fireEvent.change(screen.getByPlaceholderText("Ask Genie about food…"), {
      target: { value: "Find restaurants" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));

    expect(await screen.findByText("I found two restaurants.")).toBeInTheDocument();
    expect(screen.getByText("2 restaurants found")).toBeInTheDocument();
  });

  it("shows safe backend errors and allows retry", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(sseResponse([
      { type: "status", status: "streaming", conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896" },
      { type: "error", code: "GEMINI_API_FAILURE", message: "The Gemini service is temporarily unavailable." },
      { type: "done", conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896" },
    ])));
    render(<ChatInterface userName="Test User" />);
    fireEvent.change(screen.getByPlaceholderText("Ask Genie about food…"), {
      target: { value: "Find restaurants" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByText("The Gemini service is temporarily unavailable.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("handles session expiry safely", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({
        error: { code: "UNAUTHENTICATED", message: "Sign in to continue." },
      }),
    }));
    render(<ChatInterface userName="Test User" />);
    fireEvent.change(screen.getByPlaceholderText("Ask Genie about food…"), {
      target: { value: "Find restaurants" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(await screen.findByText("Your session expired. Sign in again to continue.")).toBeInTheDocument();
  });

  it("uses the trusted confirmation endpoint without exposing a confirmation ID", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(sseResponse([
        { type: "status", status: "streaming", conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896" },
        {
          type: "tool-result",
          toolName: "preview_order",
          output: {
            data: {
              total: 343,
              requiresAdditionalConfirmation: false,
            },
          },
        },
        { type: "done", conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896" },
      ]))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: { orderId: "order-test", status: "PLACED" },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);
    const refreshListener = vi.fn();
    window.addEventListener("twiggy-cart-refresh", refreshListener);
    try {
      render(<ChatInterface userName="Test User" />);
      fireEvent.change(screen.getByPlaceholderText("Ask Genie about food…"), {
        target: { value: "Preview my order" },
      });
      fireEvent.click(screen.getByRole("button", { name: "Send message" }));
      const confirmButton = await screen.findByRole("button", { name: "Confirm order" });
      fireEvent.click(confirmButton);
      await waitFor(() => {
        expect(screen.getByText("Order placed")).toBeInTheDocument();
      });
      const confirmRequest = fetchMock.mock.calls[1]?.[1] as RequestInit;
      expect(JSON.parse(String(confirmRequest.body))).toEqual({
        conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
        confirmed: true,
        additionalHighValueConfirmation: false,
      });
      expect(refreshListener).toHaveBeenCalledOnce();
    } finally {
      window.removeEventListener("twiggy-cart-refresh", refreshListener);
    }
  });

  it("requires two-step high-value confirmation in Genie chat", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(sseResponse([
        { type: "status", status: "streaming", conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896" },
        {
          type: "tool-result",
          toolName: "preview_order",
          output: {
            data: {
              total: 2600,
              requiresAdditionalConfirmation: true,
            },
          },
        },
        { type: "done", conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896" },
      ]))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: { orderId: "order-hv", status: "PLACED" },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);
    render(<ChatInterface userName="Test User" />);
    fireEvent.change(screen.getByPlaceholderText("Ask Genie about food…"), {
      target: { value: "Preview my big order" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    fireEvent.click(await screen.findByRole("button", {
      name: "Continue to high-value confirmation",
    }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/Step 2 of 2/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", {
      name: "Confirm and place high-value order",
    }));
    await waitFor(() => {
      expect(screen.getByText("Order placed")).toBeInTheDocument();
    });
    const confirmRequest = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect(JSON.parse(String(confirmRequest.body))).toEqual({
      conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
      confirmed: true,
      additionalHighValueConfirmation: true,
    });
  });
});
