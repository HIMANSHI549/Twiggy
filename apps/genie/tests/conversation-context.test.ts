import { describe, expect, it } from "vitest";
import { ConversationManager, type ConversationMessage } from "../src/agent/conversation.js";

const user = (content: string): ConversationMessage => ({ role: "user", content });
const assistant = (content: string): ConversationMessage => ({ role: "assistant", content });

describe("conversation follow-ups", () => {
  it("retains earlier turns when a client sends a single follow-up", () => {
    const manager = new ConversationManager(6, 60000);
    const first = manager.prepare("test-session", undefined, [user("Find Jain lunch under 300")]);
    const next = manager.prepare("test-session", first.conversationId, [user("Make it two")]);
    expect(next.conversationId).toBe(first.conversationId);
    expect(next.messages).toEqual([user("Find Jain lunch under 300"), user("Make it two")]);
  });

  it("uses a supplied full history without duplicating earlier turns", () => {
    const manager = new ConversationManager(6, 60000);
    const first = manager.prepare("test-session", undefined, [user("Find lunch")]);
    const history = [user("Find lunch"), assistant("Which restaurant?"), user("R001")];
    expect(manager.prepare("test-session", first.conversationId, history).messages).toEqual(history);
  });

  it("bounds accumulated follow-ups", () => {
    const manager = new ConversationManager(3, 60000);
    const first = manager.prepare("test-session", undefined, [user("one"), assistant("two"), user("three")]);
    expect(manager.prepare("test-session", first.conversationId, [user("four")]).messages)
      .toEqual([assistant("two"), user("three"), user("four")]);
  });
});

describe("mocked conversation handoff", () => {
  it("passes clarification and quantity edits with the original constraints to the runner", async () => {
    const { vi } = await import("vitest");
    const { GenieAgent } = await import("../src/agent/genie.js");
    const manager = new ConversationManager(10, 60000);
    const history = [
      user("Find vegan lunch under 300"),
      assistant("Which restaurant would you prefer?"),
      user("The first one"),
      assistant("How many servings?"),
      user("One"),
    ];
    const first = manager.prepare("test-session", undefined, history);
    const next = manager.prepare("test-session", first.conversationId, [user("Make it two instead")]);
    const stream = vi.fn().mockReturnValue({ text: "Updated quantity to two." });
    const agent = new GenieAgent({ stream } as never);
    const messages = next.messages.map(message => ({ role: message.role, content: message.content }));
    expect(agent.stream({ messages, tools: {} })).toEqual({ text: "Updated quantity to two." });
    expect(stream).toHaveBeenCalledWith({ messages: [...history, user("Make it two instead")], tools: {} });
  });
});