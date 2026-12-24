import { describe, expect, it, vi } from "vitest";
import { ConversationManager } from "../src/agent/conversation.js";
import {
  OrderConfirmationError,
  OrderConfirmationService,
} from "../src/services/order-confirmation.js";
import { McpIntegrationError } from "../src/mcp/errors.js";
import type { McpToolAdapter } from "../src/mcp/tool-adapter.js";

function setupPreview(total = 343, requiresAdditionalConfirmation = false) {
  const conversations = new ConversationManager(20, 60000);
  const conversation = conversations.prepare("Bearer user", undefined, [
    { role: "user", content: "Place my order" },
  ]);
  conversations.recordPreview("Bearer user", conversation.conversationId, {
    data: {
      confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
      expiresAt: "2099-01-01T00:00:00.000Z",
      total,
      requiresAdditionalConfirmation,
    },
  });
  return { conversations, conversationId: conversation.conversationId };
}

describe("Application-controlled order confirmation", () => {
  it("uses the stored genuine preview ID and clears it after placement", async () => {
    const { conversations, conversationId } = setupPreview();
    const callTool = vi.fn().mockResolvedValue({ data: { orderId: "order-test" } });
    const service = new OrderConfirmationService(
      conversations,
      { callTool } as unknown as McpToolAdapter,
    );
    await service.confirm("Bearer user", {
      conversationId,
      confirmed: true,
    });

    expect(callTool).toHaveBeenCalledWith("Bearer user", {
      name: "place_order",
      arguments: {
        confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
        additionalHighValueConfirmation: false,
      },
    });
    expect(conversations.getPreview("Bearer user", conversationId)).toBeUndefined();
    await expect(service.confirm("Bearer user", {
      conversationId,
      confirmed: true,
    })).rejects.toMatchObject({
      code: "NO_ORDER_PREVIEW",
    });
  });

  it("requires explicit confirmation and a second confirmation for high-value previews", async () => {
    const { conversations, conversationId } = setupPreview(2500, true);
    const callTool = vi.fn();
    const service = new OrderConfirmationService(
      conversations,
      { callTool } as unknown as McpToolAdapter,
    );

    await expect(service.confirm("Bearer user", {
      conversationId,
      confirmed: false,
    })).rejects.toBeInstanceOf(OrderConfirmationError);
    await expect(service.confirm("Bearer user", {
      conversationId,
      confirmed: true,
    })).rejects.toMatchObject({
      code: "ADDITIONAL_CONFIRMATION_REQUIRED",
    });
    expect(callTool).not.toHaveBeenCalled();

    await service.confirm("Bearer user", {
      conversationId,
      confirmed: true,
      additionalHighValueConfirmation: true,
    });
    expect(callTool).toHaveBeenCalledWith("Bearer user", {
      name: "place_order",
      arguments: {
        confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
        additionalHighValueConfirmation: true,
      },
    });
  });

  it("does not accept an arbitrary confirmation ID", async () => {
    const conversations = new ConversationManager(20, 60000);
    const service = new OrderConfirmationService(
      conversations,
      { callTool: vi.fn() } as unknown as McpToolAdapter,
    );
    await expect(service.confirm("Bearer user", {
      conversationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
      confirmed: true,
      confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
    })).rejects.toMatchObject({
      code: "INVALID_CONFIRMATION_REQUEST",
    });
  });

  it("does not allow another authenticated user to use a stored preview", async () => {
    const { conversations, conversationId } = setupPreview();
    const callTool = vi.fn();
    const service = new OrderConfirmationService(
      conversations,
      { callTool } as unknown as McpToolAdapter,
    );

    await expect(service.confirm("Bearer another-user", {
      conversationId,
      confirmed: true,
    })).rejects.toMatchObject({
      code: "NO_ORDER_PREVIEW",
    });
    expect(callTool).not.toHaveBeenCalled();
  });

  it.each([
    ["CONFIRMATION_EXPIRED", "ORDER_CONFIRMATION_EXPIRED"],
    ["CONFIRMATION_ALREADY_USED", "ORDER_CONFIRMATION_ALREADY_USED"],
    ["CONFIRMATION_NOT_FOUND", "ORDER_CONFIRMATION_NOT_FOUND"],
    ["CART_CHANGED_AFTER_PREVIEW", "ORDER_CONFIRMATION_STALE"],
  ])("maps %s to a distinct safe confirmation error", async (toolCode, expectedCode) => {
    const { conversations, conversationId } = setupPreview();
    const callTool = vi.fn().mockRejectedValue(new McpIntegrationError(
      "MCP_TOOL_ERROR",
      "The MCP tool failed.",
      { code: toolCode, message: "database error with stack trace" },
    ));
    const service = new OrderConfirmationService(
      conversations,
      { callTool } as unknown as McpToolAdapter,
    );

    await expect(service.confirm("Bearer user", {
      conversationId,
      confirmed: true,
    })).rejects.toMatchObject({
      code: expectedCode,
    });
  });
});
