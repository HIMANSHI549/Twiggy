"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  Bot,
  LoaderCircle,
  MessageCircle,
  RotateCcw,
  Send,
  Sparkles,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { VoiceInput } from "@/components/chat/voice-input";
import { SavedPreferenceDraft } from "@/components/chat/saved-preference-draft";
import { ErrorState } from "@/components/ui/error-state";
import { parseGenieSseStream, type GenieEvent } from "@/lib/genie-sse";
import { trimGenieChatHistory } from "@/lib/genie-chat-history";

type MessageStatus = "complete" | "streaming" | "error";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  status?: MessageStatus;
}

interface PreviewResult {
  total: number;
  requiresAdditionalConfirmation: boolean;
}

interface OrderResult {
  orderId: string;
  status: string;
}

const examplePrompts = [
  "Bengaluru mein 300 ke andar veg khana dikhao",
  "Find vegetarian restaurants in Bengaluru",
  "Show me vegan dishes under ₹500",
  "What's in my cart?",
];

function messageId() {
  return globalThis.crypto?.randomUUID?.() ??
    `message-${Date.now()}-${Math.random()}`;
}

function toolProgress(toolName: string): string {
  const labels: Record<string, string> = {
    search_restaurants: "Searching restaurants…",
    get_menu: "Checking the menu…",
    add_to_cart: "Updating your cart…",
    view_cart: "Viewing your cart…",
    preview_order: "Preparing an order preview…",
    track_order: "Checking your order…",
    cancel_order: "Cancelling your order…",
  };
  return labels[toolName] ?? `Running ${toolName}…`;
}

function previewFromOutput(output: unknown): PreviewResult | null {
  if (
    typeof output !== "object" ||
    output === null ||
    !("data" in output) ||
    typeof output.data !== "object" ||
    output.data === null
  ) {
    return null;
  }
  const data = output.data;
  if (
    "total" in data &&
    typeof data.total === "number" &&
    "requiresAdditionalConfirmation" in data &&
    typeof data.requiresAdditionalConfirmation === "boolean"
  ) {
    return {
      total: data.total,
      requiresAdditionalConfirmation:
        data.requiresAdditionalConfirmation,
    };
  }
  return null;
}

function orderFromOutput(output: unknown): OrderResult | null {
  if (
    typeof output !== "object" ||
    output === null ||
    !("data" in output) &&
    !("orderId" in output)
  ) {
    return null;
  }
  const data =
    "data" in output &&
    typeof output.data === "object" &&
    output.data !== null
      ? output.data
      : output;
  if (
    "orderId" in data &&
    typeof data.orderId === "string" &&
    "status" in data &&
    typeof data.status === "string"
  ) {
    return { orderId: data.orderId, status: data.status };
  }
  return null;
}

function summarizeToolResult(toolName: string, output: unknown): string {
  if (
    typeof output === "object" &&
    output !== null &&
    "data" in output &&
    output.data !== undefined
  ) {
    const data = output.data;
    if (
      toolName === "search_restaurants" &&
      Array.isArray(data)
    ) {
      return `${data.length} restaurant${data.length === 1 ? "" : "s"} found`;
    }
    if (
      toolName === "get_menu" &&
      Array.isArray(data)
    ) {
      return `${data.length} menu item${data.length === 1 ? "" : "s"} found`;
    }
    if (
      typeof data !== "object" ||
      data === null
    ) {
      return "Tool completed";
    }
    if (
      toolName === "preview_order" &&
      "total" in data &&
      typeof data.total === "number"
    ) {
      return `Preview ready · ₹${data.total}`;
    }
    if (
      toolName === "view_cart" &&
      "total" in data &&
      typeof data.total === "number"
    ) {
      return `Cart total · ₹${data.total}`;
    }
    if (
      "status" in data &&
      typeof data.status === "string"
    ) {
      return `Order status · ${data.status}`;
    }
  }
  return "Tool completed";
}

export function ChatInterface({
  userName,
}: {
  userName: string;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [toolActivity, setToolActivity] = useState<string | null>(null);
  const [toolResults, setToolResults] = useState<
    Array<{ id: string; toolName: string; summary: string }>
  >([]);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [highValueStepConfirmed, setHighValueStepConfirmed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmationError, setConfirmationError] = useState<string | null>(
    null,
  );
  const [orderResult, setOrderResult] = useState<OrderResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, pending, toolActivity, toolResults]);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const sendRequest = useCallback(async (
    history: ChatMessage[],
    conversation: string | null,
  ) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPending(true);
    setStreamError(null);
    setToolActivity(null);

    const assistantId = messageId();
    setMessages((current) => [
      ...current,
      {
        id: assistantId,
        role: "assistant",
        content: "",
        status: "streaming",
      },
    ]);

    let sawDone = false;
    let failed = false;
    try {
      const response = await fetch("/api/genie/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(conversation ? { conversationId: conversation } : {}),
          messages: trimGenieChatHistory(
            history.filter((message) => message.status !== "error"),
          ).map(({ role, content }) => ({ role, content })),
        }),
        signal: controller.signal,
      });
      if (!response.ok) {
        const payload = await response.json() as {
          error?: { code?: string; message?: string };
        };
        if (response.status === 401) {
          throw new Error("Your session expired. Sign in again to continue.");
        }
        throw new Error(payload.error?.message ?? "Genie could not respond.");
      }
      if (!response.body) {
        throw new Error("The Genie stream was unavailable.");
      }

      const handleEvent = (event: GenieEvent) => {
        if (event.type === "status" && event.status === "streaming") {
          setConversationId(event.conversationId);
        } else if (event.type === "text") {
          setMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? { ...message, content: message.content + event.text }
                : message,
            ),
          );
        } else if (event.type === "tool-status") {
          setToolActivity(
            event.status === "started" || event.status === "input-start"
              ? toolProgress(event.toolName)
              : `${event.toolName} failed`,
          );
        } else if (event.type === "tool-result") {
          setToolActivity(null);
          if (event.toolName === "add_to_cart") {
            window.dispatchEvent(new Event("twiggy-cart-refresh"));
          }
          setToolResults((current) => [
            ...current,
            {
              id: messageId(),
              toolName: event.toolName,
              summary: summarizeToolResult(event.toolName, event.output),
            },
          ]);
          if (event.toolName === "preview_order") {
            const previewOutput = previewFromOutput(event.output);
            if (previewOutput) {
              setPreview(previewOutput);
              setHighValueStepConfirmed(false);
              setConfirmationError(null);
            }
          }
        } else if (event.type === "error") {
          failed = true;
          setStreamError(event.message);
          setMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? { ...message, status: "error" }
                : message,
            ),
          );
        } else if (event.type === "done") {
          sawDone = true;
          setConversationId(event.conversationId);
        }
      };

      const completed = await parseGenieSseStream(
        response.body,
        handleEvent,
      );
      sawDone = sawDone || completed;
      if (!sawDone && !failed) {
        throw new Error("The Genie stream ended unexpectedly.");
      }
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId && !failed
            ? { ...message, status: "complete" }
            : message,
        ),
      );
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      const message =
        error instanceof Error
          ? error.message
          : "The Genie stream was interrupted.";
      setStreamError(message);
      setMessages((current) =>
        current.map((item) =>
          item.id === assistantId
            ? { ...item, status: "error" }
            : item,
        ),
      );
    } finally {
      setPending(false);
      setToolActivity(null);
    }
  }, []);

  const sendMessage = useCallback((content: string) => {
    const trimmed = content.trim();
    if (!trimmed || pending) return;
    const userMessage: ChatMessage = {
      id: messageId(),
      role: "user",
      content: trimmed,
    };
    const history = [...messages, userMessage];
    setMessages(history);
    setInput("");
    void sendRequest(history, conversationId);
  }, [conversationId, messages, pending, sendRequest]);

  const retry = useCallback(() => {
    const lastUser = [...messages].reverse().find(
      (message) => message.role === "user",
    );
    if (!lastUser || pending) return;
    const history = messages.filter(
      (message) => message.status !== "error",
    );
    void sendRequest(history, conversationId);
  }, [conversationId, messages, pending, sendRequest]);

  const confirmOrder = useCallback(async (
    additionalHighValueConfirmation: boolean,
  ) => {
    if (!conversationId || confirming) return;
    setConfirming(true);
    setConfirmationError(null);
    try {
      const response = await fetch("/api/genie/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId,
          confirmed: true,
          additionalHighValueConfirmation,
        }),
      });
      const payload = await response.json() as {
        data?: unknown;
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(payload.error?.message ?? "Confirmation failed.");
      }
      const result = orderFromOutput(payload);
      if (!result) {
        throw new Error("The confirmation response was invalid.");
      }
      setOrderResult(result);
      setPreview(null);
      setHighValueStepConfirmed(false);
      window.dispatchEvent(new Event("twiggy-cart-refresh"));
    } catch (error) {
      setConfirmationError(
        error instanceof Error
          ? error.message
          : "The order could not be confirmed.",
      );
    } finally {
      setConfirming(false);
    }
  }, [confirming, conversationId]);

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      sendMessage(input);
    }
  }

  function startNewConversation() {
    abortRef.current?.abort();
    setMessages([]);
    setConversationId(null);
    setPending(false);
    setStreamError(null);
    setToolActivity(null);
    setToolResults([]);
    setPreview(null);
    setHighValueStepConfirmed(false);
    setConfirmationError(null);
    setOrderResult(null);
  }

  return (
    <div className="grid min-h-[calc(100vh-12rem)] overflow-hidden rounded-[2rem] border border-[#e5dacd] bg-white shadow-[0_22px_70px_rgba(84,54,35,0.10)] lg:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="flex min-h-[650px] flex-col">
        <header className="flex items-center justify-between border-b border-[#eadfd6] px-5 py-4 sm:px-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#e75b38]">
              Genie
            </p>
            <p className="mt-1 text-sm text-[#746b64]">
              Hi {userName}, what would you like to eat?
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={startNewConversation}
            disabled={pending}
          >
            New chat
          </Button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-7">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-xl py-10 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[#f8e8e1] text-[#e75b38]">
                <Sparkles size={24} />
              </div>
              <h2 className="mt-5 text-2xl font-semibold tracking-tight">
                What can I help you find?
              </h2>
              <p className="mt-3 text-sm leading-6 text-[#746b64]">
                Ask about restaurants, menus, dietary preferences or your cart.
              </p>
              <div className="mt-7 grid gap-3">
                {examplePrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    className="rounded-2xl border border-[#e5dacd] bg-[#fffaf5] px-4 py-3 text-left text-sm font-medium text-[#625a54] hover:border-[#e75b38]/50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {messages.filter((message) => !(message.role === "assistant" && message.status === "error" && !message.content)).map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-3 ${message.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {message.role === "assistant" ? (
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#302925] text-white">
                      <Bot size={16} />
                    </div>
                  ) : null}
                  <div
                    className={`max-w-[85%] rounded-[1.35rem] px-4 py-3 text-sm leading-6 ${
                      message.role === "user"
                        ? "bg-[#e75b38] text-white"
                        : message.status === "error"
                          ? "border border-[#efc8bc] bg-[#fff4f1] text-[#7d4d42]"
                          : "bg-[#f4ede6] text-[#3c3733]"
                    }`}
                  >
                    {message.content ||
                      (message.status === "streaming" ? (
                        <span className="flex items-center gap-2">
                          <LoaderCircle size={14} className="animate-spin" />
                          Thinking…
                        </span>
                      ) : null)}
                  </div>
                  {message.role === "user" ? (
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#f4ede6] text-[#625a54]">
                      <User size={16} />
                    </div>
                  ) : null}
                </div>
              ))}
              {toolActivity ? (
                <div className="flex items-center gap-2 text-xs font-medium text-[#746b64]">
                  <LoaderCircle size={14} className="animate-spin" />
                  {toolActivity}
                </div>
              ) : null}
              {streamError ? (
                <div className="space-y-3">
                  <ErrorState
                    title="Genie could not complete the request"
                    description={streamError}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={retry}
                    disabled={pending}
                  >
                    <RotateCcw size={15} className="mr-2" />
                    Retry
                  </Button>
                </div>
              ) : null}
              <div ref={endRef} />
            </div>
          )}
        </div>

        <div className="border-t border-[#eadfd6] p-4 sm:p-5">
          <div className="flex items-end gap-3">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKeyDown}
              rows={1}
              maxLength={4000}
              placeholder="Ask Genie about food…"
              className="min-h-12 flex-1 resize-none rounded-2xl border border-[#ded3c8] bg-white px-4 py-3 text-sm outline-none focus:border-[#e75b38]"
            />
            <Button
              type="button"
              size="lg"
              className="h-12 w-12 px-0"
              onClick={() => sendMessage(input)}
              disabled={pending || input.trim().length === 0}
              aria-label="Send message"
            >
              <Send size={18} />
            </Button>
          </div>
          <SavedPreferenceDraft disabled={pending} onDraft={setInput} />
          <VoiceInput disabled={pending} onTranscript={(text) => setInput((current) => (current + (current ? " " : "") + text).slice(0, 4000))} />
          <p className="mt-2 text-[11px] text-[#8a8179]">
            Enter sends · Shift+Enter adds a new line
          </p>
        </div>
      </div>

      <aside className="border-t border-[#eadfd6] bg-[#f4ede6] p-5 lg:border-l lg:border-t-0">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#302925]">
          <MessageCircle size={17} />
          Activity
        </div>
        <div className="mt-5 space-y-3">
          {toolResults.length === 0 ? (
            <p className="text-xs leading-5 text-[#746b64]">
              Tool progress and safe summaries appear here.
            </p>
          ) : (
            toolResults.map((result) => (
              <div
                key={result.id}
                className="rounded-2xl border border-[#e0d1c4] bg-white p-3"
              >
                <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#e75b38]">
                  {result.toolName}
                </p>
                <p className="mt-1 text-xs text-[#625a54]">{result.summary}</p>
              </div>
            ))
          )}
        </div>

        {preview ? (
          <div className="mt-6 rounded-2xl border border-[#e2d5c8] bg-white p-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#e75b38]">
              Backend preview ready
            </p>
            <p className="mt-2 text-sm font-semibold text-[#302925]">
              ₹{preview.total}
            </p>
            {preview.requiresAdditionalConfirmation ? (
              <p className="mt-2 text-xs leading-5 text-[#746b64]">
                This preview requires separate high-value confirmation.
              </p>
            ) : null}
            {confirmationError ? (
              <p role="alert" className="mt-3 text-xs text-[#b4422b]">
                {confirmationError}
              </p>
            ) : null}
            {preview.requiresAdditionalConfirmation ? (
              highValueStepConfirmed ? (
                <div className="mt-4 space-y-2">
                  <p className="text-xs leading-5 text-[#7d4d42]">
                    Step 2 of 2: Confirm placement of this ₹{preview.total} order.
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    className="w-full"
                    disabled={confirming || !conversationId}
                    onClick={() => void confirmOrder(true)}
                  >
                    {confirming
                      ? "Confirming…"
                      : "Confirm and place high-value order"}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    disabled={confirming}
                    onClick={() => setHighValueStepConfirmed(false)}
                  >
                    Go back
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  className="mt-4 w-full"
                  disabled={confirming || !conversationId}
                  onClick={() => setHighValueStepConfirmed(true)}
                >
                  Continue to high-value confirmation
                </Button>
              )
            ) : (
              <Button
                type="button"
                size="sm"
                className="mt-4 w-full"
                disabled={confirming || !conversationId}
                onClick={() => void confirmOrder(false)}
              >
                {confirming ? "Confirming…" : "Confirm order"}
              </Button>
            )}
          </div>
        ) : null}

        {orderResult ? (
          <div role="status" className="mt-6 rounded-2xl border border-[#bdd8c3] bg-[#f1faf3] p-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#477b52]">
              Order placed
            </p>
            <p className="mt-2 text-sm font-semibold text-[#302925]">
              {orderResult.status}
            </p>
            <p className="mt-1 text-xs text-[#746b64]">
              Order {orderResult.orderId}
            </p>
            <a
              href={`/orders/${encodeURIComponent(orderResult.orderId)}`}
              className="mt-3 inline-block text-xs font-semibold text-[#e75b38] hover:underline"
            >
              Track order
            </a>
          </div>
        ) : null}
      </aside>
    </div>
  );
}
