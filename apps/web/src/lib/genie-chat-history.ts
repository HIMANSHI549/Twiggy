import { GENIE_MAX_CHAT_MESSAGES } from "./genie-schemas";

export function trimGenieChatHistory<T extends { role: "user" | "assistant" }>(
  history: readonly T[],
): T[] {
  const recent = history.slice(-GENIE_MAX_CHAT_MESSAGES);
  // A leading assistant response may belong to a discarded user turn.
  const firstUser = recent.findIndex((message) => message.role === "user");
  return firstUser < 0 ? [] : recent.slice(firstUser);
}
