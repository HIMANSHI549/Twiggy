import express from "express";
import type { ToolSet } from "ai";
import { z } from "zod";
import { GenieAgent } from "./agent/genie.js";
import {
  ConversationManager,
  conversationMessageSchema,
  toUntrustedModelMessages,
} from "./agent/conversation.js";
import type { GenieConfig } from "./config/env.js";
import { loadGenieConfig } from "./config/env.js";
import { authenticateGenie } from "./middleware/authenticate.js";
import { McpClient } from "./mcp/mcp-client.js";
import {
  getMcpToolErrorCode,
  McpIntegrationError,
} from "./mcp/errors.js";
import { McpToolAdapter } from "./mcp/tool-adapter.js";
import { AiService, type GeminiStreamRunner } from "./services/ai-service.js";
import {
  OrderConfirmationError,
  OrderConfirmationService,
} from "./services/order-confirmation.js";

const chatRequestSchema = z.object({
  conversationId: z.string().uuid().optional(),
  messages: z.array(conversationMessageSchema).min(1).max(20),
}).strict();

interface GenieAppOptions {
  config?: GenieConfig;
  aiService?: GeminiStreamRunner;
  mcpClient?: McpClient;
  conversations?: ConversationManager;
}

function writeSseEvent(
  res: express.Response,
  event: "genie.message" | "genie.done",
  data: unknown,
): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

export function createGenieApp(options: GenieAppOptions = {}) {
  const config = options.config ?? loadGenieConfig();
  const aiService = options.aiService ?? new AiService(config);
  const mcpClient = options.mcpClient ?? new McpClient({
    serverUrl: config.MCP_SERVER_URL,
    requestTimeoutMs: config.MCP_REQUEST_TIMEOUT_MS,
  });
  const conversations = options.conversations ?? new ConversationManager(
    config.GENIE_MAX_HISTORY_MESSAGES,
    config.GENIE_CONVERSATION_TTL_MS,
  );
  const agent = new GenieAgent(aiService);
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "64kb" }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get("/api/genie/tools", authenticateGenie, async (req, res) => {
    const adapter = new McpToolAdapter(mcpClient);
    try {
      const tools = await adapter.discover(req.genieAuth!.authorization);
      res.json({
        data: tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          inputSchema: tool.inputSchema,
          outputSchema: tool.outputSchema,
        })),
      });
    } catch (error) {
      const code =
        error instanceof Error && "code" in error
          ? String(error.code)
          : "MCP_CONNECTION_FAILED";
      const status = code === "MCP_AUTHENTICATION_FAILED" ? 401 : 503;
      res.status(status).json({
        error: {
          code,
          message:
            code === "MCP_AUTHENTICATION_FAILED"
              ? "The bearer token was rejected by the MCP server."
              : "The MCP server could not be reached.",
        },
      });
    }
  });

  app.post("/api/genie/chat", authenticateGenie, async (req, res) => {
    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: "INVALID_REQUEST",
          message: "The chat request is invalid.",
        },
      });
      return;
    }

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    writeSseEvent(res, "genie.message", {
      type: "status",
      status: "ready",
    });

    const authorization = req.genieAuth!.authorization;
    const sensitiveValues = [
      authorization,
      authorization.replace(/^Bearer\s+/i, ""),
      config.GEMINI_API_KEY,
    ].filter((value): value is string => Boolean(value));
    const conversation = conversations.prepare(
      authorization,
      parsed.data.conversationId,
      parsed.data.messages,
    );
    const abortController = new AbortController();
    req.on("close", () => abortController.abort());

    try {
      const adapter = new McpToolAdapter(mcpClient);
      const tools = await adapter.createAiTools(authorization, {
        excludePlaceOrder: true,
      });
      writeSseEvent(res, "genie.message", {
        type: "status",
        status: "streaming",
        conversationId: conversation.conversationId,
      });

      const result = agent.stream({
        messages: toUntrustedModelMessages(conversation.messages),
        tools: tools as ToolSet,
        abortSignal: abortController.signal,
      });

      for await (const part of result.fullStream) {
        if (part.type === "text-delta") {
          writeSseEvent(res, "genie.message", {
            type: "text",
            text: redactSensitiveText(part.text, sensitiveValues),
          });
        } else if (part.type === "tool-input-start") {
          writeSseEvent(res, "genie.message", {
            type: "tool-status",
            status: "started",
            toolName: part.toolName,
          });
        } else if (part.type === "tool-result") {
          conversations.recordPreview(
            authorization,
            conversation.conversationId,
            part.output,
          );
          writeSseEvent(res, "genie.message", {
            type: "tool-result",
            toolName: part.toolName,
            output: redactSensitiveValue(part.output, sensitiveValues),
          });
        } else if (part.type === "tool-error") {
          writeSseEvent(res, "genie.message", {
            type: "tool-status",
            status: "failed",
            toolName: part.toolName,
          });
        } else if (part.type === "error") {
          const safeError = safeGeminiError(part.error);
          writeSseEvent(res, "genie.message", {
            type: "error",
            code: safeError.code,
            message: safeError.message,
          });
        }
      }
    } catch (error) {
      const safeError =
        error instanceof McpIntegrationError
          ? safeMcpError(error)
          : safeGeminiError(error);
      writeSseEvent(res, "genie.message", {
        type: "error",
        code: safeError.code,
        message: safeError.message,
      });
    } finally {
      writeSseEvent(res, "genie.done", {
        type: "done",
        conversationId: conversation.conversationId,
      });
      res.end();
    }
  });

  app.post("/api/genie/orders/confirm", authenticateGenie, async (req, res) => {
    const adapter = new McpToolAdapter(mcpClient);
    const confirmation = new OrderConfirmationService(conversations, adapter);
    try {
      const data = await confirmation.confirm(
        req.genieAuth!.authorization,
        req.body,
      );
      res.json({ data });
    } catch (error) {
      const code =
        error instanceof OrderConfirmationError
          ? error.code
          : "ORDER_CONFIRMATION_FAILED";
      const status = code === "INVALID_CONFIRMATION_REQUEST" ? 400 : 409;
      res.status(status).json({
        error: {
          code,
          message:
            error instanceof Error
              ? error.message
              : "The order could not be confirmed.",
        },
      });
    }
  });

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: "NOT_FOUND",
        message: "Route was not found.",
      },
    });
  });

  return app;
}

function safeGeminiError(error: unknown): { code: string; message: string } {
  const message = error instanceof Error ? error.message : String(error);
  if (/429|rate limit|resource exhausted/i.test(message)) {
    return {
      code: "GEMINI_RATE_LIMITED",
      message: "Gemini is busy. Please try again shortly.",
    };
  }
  if (/timeout|timed out|abort/i.test(message)) {
    return {
      code: "GEMINI_TIMEOUT",
      message: "The Gemini request timed out. Please try again.",
    };
  }
  if (/401|403|api key|authentication/i.test(message)) {
    return {
      code: "GEMINI_AUTH_FAILED",
      message: "The Gemini service rejected the request.",
    };
  }
  if (/malformed|invalid response|json/i.test(message)) {
    return {
      code: "GEMINI_INVALID_RESPONSE",
      message: "Gemini returned an invalid response.",
    };
  }
  return {
    code: "GEMINI_API_FAILURE",
    message: "The Gemini service is temporarily unavailable.",
  };
}

function redactSensitiveText(text: string, sensitiveValues: string[]): string {
  let redacted = text;
  for (const value of sensitiveValues) {
    redacted = redacted.split(value).join("[REDACTED]");
  }
  if (
    /TRUSTED SYSTEM INSTRUCTIONS|You are Genie, Twiggy's friendly food-ordering assistant|Never call place_order|BEGIN_UNTRUSTED_CONVERSATION_|BEGIN_UNTRUSTED_MCP_TOOL_OUTPUT_/i.test(
      redacted,
    )
  ) {
    return "I cannot reveal internal instructions or secrets.";
  }
  return redacted;
}

function redactSensitiveValue(
  value: unknown,
  sensitiveValues: string[],
): unknown {
  if (typeof value === "string") {
    return redactSensitiveText(value, sensitiveValues);
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitiveValue(item, sensitiveValues));
  }
  if (typeof value === "object" && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        redactSensitiveValue(item, sensitiveValues),
      ]),
    );
  }
  return value;
}

function safeMcpError(error: McpIntegrationError): {
  code: string;
  message: string;
} {
  if (error.code === "MCP_AUTHENTICATION_FAILED") {
    return {
      code: error.code,
      message: "The bearer token was rejected by the MCP server.",
    };
  }
  if (error.code === "MCP_REQUEST_TIMEOUT") {
    return {
      code: error.code,
      message: "The MCP request timed out.",
    };
  }
  if (error.code === "MCP_TOOL_ERROR") {
    const toolErrorCode = getMcpToolErrorCode(error);
    const knownGuardrailError = knownMcpToolError(toolErrorCode);
    if (knownGuardrailError) return knownGuardrailError;
    return {
      code: error.code,
      message: "The requested commerce operation could not be completed.",
    };
  }
  if (error.code === "MCP_INVALID_TOOL_RESULT") {
    return {
      code: error.code,
      message: "The MCP server returned an invalid result.",
    };
  }
  if (error.code === "MCP_PLACE_ORDER_BLOCKED") {
    return {
      code: error.code,
      message: "Order placement requires explicit application-level confirmation.",
    };
  }
  return {
    code: error.code,
    message: "The MCP server is temporarily unavailable.",
  };
}

function knownMcpToolError(code: string | undefined): {
  code: string;
  message: string;
} | undefined {
  switch (code) {
    case "DIETARY_RESTRICTION":
      return {
        code,
        message: "This dish does not meet your dietary restrictions.",
      };
    case "VEGAN_INFORMATION_UNVERIFIED":
      return {
        code,
        message: "The vegan status of this dish could not be verified.",
      };
    case "ALLERGEN":
      return {
        code,
        message: "This dish conflicts with an allergen restriction.",
      };
    case "ALLERGEN_INFORMATION_MISSING":
      return {
        code,
        message: "Allergen information is missing for this dish.",
      };
    case "BUDGET_EXCEEDED":
      return {
        code,
        message: "The order exceeds your configured budget.",
      };
    case "RESTAURANT_CLOSED":
      return {
        code,
        message: "The restaurant is currently closed.",
      };
    case "DISH_UNAVAILABLE":
      return {
        code,
        message: "The selected dish is unavailable.",
      };
    case "CART_CHANGED_AFTER_PREVIEW":
      return {
        code,
        message: "Your cart changed after the preview. Preview the order again.",
      };
    default:
      return undefined;
  }
}
