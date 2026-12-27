import { z } from "zod";

export const GENIE_MAX_CHAT_MESSAGES = 20;

export const genieChatRequestSchema = z.object({
  conversationId: z.string().uuid().optional(),
  messages: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(4000),
  }).strict()).min(1).max(GENIE_MAX_CHAT_MESSAGES),
}).strict();

export const genieConfirmationRequestSchema = z.object({
  conversationId: z.string().uuid(),
  confirmed: z.literal(true),
  additionalHighValueConfirmation: z.boolean().optional(),
}).strict();

export type GenieChatRequest = z.infer<typeof genieChatRequestSchema>;
export type GenieConfirmationRequest =
  z.infer<typeof genieConfirmationRequestSchema>;
