import { describe, expect, it } from "vitest";
import { trimGenieChatHistory } from "@/lib/genie-chat-history";
import { GENIE_MAX_CHAT_MESSAGES, genieChatRequestSchema } from "@/lib/genie-schemas";

describe("Genie conversation turn boundaries", () => {
  it("drops the orphaned assistant at the limit and keeps recent turns", () => {
    const history = Array.from({ length: 21 }, (_, i) => ({
      role: i % 2 === 0 ? "user" as const : "assistant" as const,
      content: "Message " + i,
    }));
    const trimmed = trimGenieChatHistory(history);
    expect(trimmed[0]).toEqual({ role: "user", content: "Message 2" });
    expect(trimmed.at(-1)).toEqual(history.at(-1));
    expect(trimmed.length).toBeLessThanOrEqual(GENIE_MAX_CHAT_MESSAGES);
    expect(genieChatRequestSchema.safeParse({ messages: trimmed }).success).toBe(true);
  });

  it("handles histories beginning or ending with either role", () => {
    const user = { role: "user" as const, content: "Question" };
    const assistant = { role: "assistant" as const, content: "Reply" };
    expect(trimGenieChatHistory([user, assistant])).toEqual([user, assistant]);
    expect(trimGenieChatHistory([assistant, user])).toEqual([user]);
    expect(trimGenieChatHistory([assistant, user, assistant])).toEqual([user, assistant]);
    expect(trimGenieChatHistory([assistant, assistant])).toEqual([]);
    expect(trimGenieChatHistory([])).toEqual([]);
  });

  it("never exceeds the limit when the retained window begins with a user", () => {
    const history = Array.from({ length: 22 }, (_, i) => ({
      role: i % 2 === 0 ? "user" as const : "assistant" as const,
      content: "Message " + i,
    }));
    const trimmed = trimGenieChatHistory(history);
    expect(trimmed).toHaveLength(GENIE_MAX_CHAT_MESSAGES);
    expect(trimmed[0]).toEqual(history[2]);
    expect(trimmed.at(-1)).toEqual(history.at(-1));
  });
});
