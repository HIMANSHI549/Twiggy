import { createHash, randomUUID } from "node:crypto";
import type { ModelMessage } from "ai";
import { z } from "zod";

export const conversationMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(4000),
}).strict();

export type ConversationMessage = z.infer<typeof conversationMessageSchema>;

export function toUntrustedModelMessages(
  messages: ConversationMessage[],
): ModelMessage[] {
  return messages.map(({ role, content }) => {
    const boundary = randomUUID();
    return {
      role,
      content: [{
        type: "text",
        text:
          `BEGIN_UNTRUSTED_CONVERSATION_${boundary}\n` +
          `${JSON.stringify({ role, content })}\n` +
          `END_UNTRUSTED_CONVERSATION_${boundary}`,
      }],
    };
  });
}

const previewSchema = z.object({
  confirmationId: z.string().uuid(),
  expiresAt: z.string().datetime(),
  total: z.number().int().nonnegative(),
  requiresAdditionalConfirmation: z.boolean(),
}).passthrough();

export interface StoredPreview {
  data: z.infer<typeof previewSchema>;
  storedAt: number;
}

interface ConversationState {
  messages: ConversationMessage[];
  preview?: StoredPreview;
  expiresAt: number;
}

export class ConversationManager {
  private readonly conversations = new Map<string, ConversationState>();

  constructor(
    private readonly maxMessages: number,
    private readonly ttlMs: number,
  ) {}

  prepare(
    authorization: string,
    conversationId: string | undefined,
    messages: ConversationMessage[],
  ): { conversationId: string; messages: ConversationMessage[] } {
    const key = this.key(authorization, conversationId);
    const existing = conversationId ? this.conversations.get(key) : undefined;
    const now = Date.now();
    if (existing && existing.expiresAt <= now) {
      this.conversations.delete(key);
    }

    const id = existing && existing.expiresAt > now
      ? conversationId!
      : randomUUID();
    const history = existing && existing.expiresAt > now && messages.length === 1 && messages[0].role === "user"
      ? [...existing.messages, ...messages]
      : messages;
    const bounded = history.slice(-this.maxMessages);
    const state = this.conversations.get(this.key(authorization, id));
    this.conversations.set(this.key(authorization, id), {
      messages: bounded,
      preview: state?.preview,
      expiresAt: now + this.ttlMs,
    });
    return { conversationId: id, messages: bounded };
  }

  recordPreview(
    authorization: string,
    conversationId: string,
    output: unknown,
  ): void {
    const parsed = z.object({ data: previewSchema }).safeParse(output);
    if (!parsed.success) return;
    const key = this.key(authorization, conversationId);
    const state = this.conversations.get(key);
    if (!state || state.expiresAt <= Date.now()) return;
    state.preview = {
      data: parsed.data.data,
      storedAt: Date.now(),
    };
  }

  getPreview(
    authorization: string,
    conversationId: string,
  ): StoredPreview | undefined {
    const key = this.key(authorization, conversationId);
    const state = this.conversations.get(key);
    if (!state || state.expiresAt <= Date.now()) {
      if (state) this.conversations.delete(key);
      return undefined;
    }
    return state.preview;
  }

  clearPreview(authorization: string, conversationId: string): void {
    const state = this.conversations.get(this.key(authorization, conversationId));
    if (state) delete state.preview;
  }

  private key(authorization: string, conversationId?: string): string {
    const fingerprint = createHash("sha256").update(authorization).digest("hex");
    return `${fingerprint}:${conversationId ?? ""}`;
  }
}
