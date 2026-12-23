import { z } from "zod";
import type { ConversationManager } from "../agent/conversation.js";
import type { McpToolAdapter } from "../mcp/tool-adapter.js";

const confirmationRequestSchema = z.object({
  conversationId: z.string().uuid(),
  confirmed: z.literal(true),
  additionalHighValueConfirmation: z.boolean().optional(),
}).strict();

export type OrderConfirmationRequest = z.infer<typeof confirmationRequestSchema>;

export class OrderConfirmationError extends Error {
  constructor(
    readonly code:
      | "INVALID_CONFIRMATION_REQUEST"
      | "NO_ORDER_PREVIEW"
      | "ORDER_PREVIEW_EXPIRED"
      | "ADDITIONAL_CONFIRMATION_REQUIRED"
      | "ORDER_CONFIRMATION_FAILED",
    message: string,
  ) {
    super(message);
    this.name = "OrderConfirmationError";
  }
}

export class OrderConfirmationService {
  constructor(
    private readonly conversations: ConversationManager,
    private readonly mcpAdapter: McpToolAdapter,
  ) {}

  async confirm(
    authorization: string,
    request: unknown,
  ): Promise<unknown> {
    const parsed = confirmationRequestSchema.safeParse(request);
    if (!parsed.success) {
      throw new OrderConfirmationError(
        "INVALID_CONFIRMATION_REQUEST",
        "Explicit confirmation is required.",
      );
    }

    const preview = this.conversations.getPreview(
      authorization,
      parsed.data.conversationId,
    );
    if (!preview) {
      throw new OrderConfirmationError(
        "NO_ORDER_PREVIEW",
        "No current order preview is available.",
      );
    }
    if (new Date(preview.data.expiresAt).getTime() <= Date.now()) {
      throw new OrderConfirmationError(
        "ORDER_PREVIEW_EXPIRED",
        "The order preview has expired. Preview the order again.",
      );
    }
    if (
      preview.data.requiresAdditionalConfirmation &&
      parsed.data.additionalHighValueConfirmation !== true
    ) {
      throw new OrderConfirmationError(
        "ADDITIONAL_CONFIRMATION_REQUIRED",
        "This order requires a separate high-value confirmation.",
      );
    }

    try {
      const result = await this.mcpAdapter.callTool(authorization, {
        name: "place_order",
        arguments: {
          confirmationId: preview.data.confirmationId,
          additionalHighValueConfirmation:
            parsed.data.additionalHighValueConfirmation ?? false,
        },
      });
      this.conversations.clearPreview(authorization, parsed.data.conversationId);
      return result;
    } catch {
      throw new OrderConfirmationError(
        "ORDER_CONFIRMATION_FAILED",
        "The order could not be placed.",
      );
    }
  }
}
