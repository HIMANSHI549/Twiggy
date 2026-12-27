import { describe, expect, it } from "vitest";
import { ConversationManager } from "../src/agent/conversation.js";
import { GENIE_SYSTEM_PROMPT } from "../src/agent/system-prompt.js";

describe("Hinglish conversation context", () => {
  it("keeps location, diet, dish, budget and cart follow-ups in order", () => {
    const manager = new ConversationManager(10, 60000);
    const requests = [
      "Mujhe Jaipur mein vegetarian food chahiye.",
      "Ek paneer dish add kar do.",
      "Budget 500 ke andar rakhna.",
      "Cart dikhao.",
    ];
    let result = manager.prepare("offline-session", undefined, [{ role: "user", content: requests[0] }]);
    for (const content of requests.slice(1)) {
      result = manager.prepare("offline-session", result.conversationId, [{ role: "user", content }]);
    }
    expect(result.messages.map(message => message.content)).toEqual(requests);
  });
  it("includes the Hinglish response-language instruction", () => {
    expect(GENIE_SYSTEM_PROMPT).toContain("including Hindi and Hinglish");
  });
});