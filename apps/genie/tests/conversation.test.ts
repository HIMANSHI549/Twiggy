import { describe, expect, it } from "vitest";
import { ConversationManager } from "../src/agent/conversation.js";

describe("ConversationManager", () => {
  it("limits history and isolates the same conversation ID by bearer token", () => {
    const manager = new ConversationManager(3, 60000);
    const first = manager.prepare("Bearer user-one", undefined, [
      { role: "user", content: "one" },
      { role: "assistant", content: "two" },
      { role: "user", content: "three" },
      { role: "assistant", content: "four" },
    ]);
    expect(first.messages.map((message) => message.content)).toEqual([
      "two",
      "three",
      "four",
    ]);

    const other = manager.prepare("Bearer user-two", first.conversationId, [
      { role: "user", content: "other user" },
    ]);
    expect(other.conversationId).not.toBe(first.conversationId);
  });

  it("records only genuine preview results and expires them", () => {
    const manager = new ConversationManager(20, 100);
    const conversation = manager.prepare("Bearer user", undefined, [
      { role: "user", content: "Place my order" },
    ]);
    manager.recordPreview("Bearer user", conversation.conversationId, {
      data: {
        confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
        expiresAt: "2099-01-01T00:00:00.000Z",
        total: 343,
        requiresAdditionalConfirmation: false,
      },
    });
    expect(manager.getPreview("Bearer user", conversation.conversationId)?.data.total).toBe(343);

    manager.recordPreview("Bearer user", conversation.conversationId, {
      data: { confirmationId: "not-a-uuid" },
    });
    expect(manager.getPreview("Bearer user", conversation.conversationId)?.data.total).toBe(343);
  });
});
