import { Ajv } from "ajv";
import { dynamicTool, jsonSchema } from "ai";
import type { Tool } from "ai";
import type { Tool as McpTool } from "@modelcontextprotocol/sdk/types.js";
import { McpClient, type McpToolCall } from "./mcp-client.js";
import { McpIntegrationError } from "./errors.js";

export interface GenieMcpTool {
  name: string;
  description?: string;
  inputSchema: McpTool["inputSchema"];
  outputSchema?: McpTool["outputSchema"];
}

export interface McpToolAdapterOptions {
  allowPlaceOrder?: boolean;
}

export interface CreateAiToolsOptions {
  excludePlaceOrder?: boolean;
}

export class McpToolAdapter {
  private readonly ajv = new Ajv({ allErrors: true, strict: false });

  constructor(
    private readonly client: McpClient,
    private readonly options: McpToolAdapterOptions = {},
  ) {}

  async discover(authorization: string): Promise<GenieMcpTool[]> {
    const tools = await this.client.discoverTools(authorization);
    return tools.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      outputSchema: tool.outputSchema,
    }));
  }

  async createAiTools(
    authorization: string,
    options: CreateAiToolsOptions = {},
  ): Promise<Record<string, Tool>> {
    const tools = await this.discover(authorization);
    return Object.fromEntries(tools
      .filter((tool) => !(options.excludePlaceOrder && tool.name === "place_order"))
      .map((tool) => [
        tool.name,
        this.createAiTool(authorization, tool),
      ]));
  }

  async callTool(
    authorization: string,
    request: McpToolCall,
  ): Promise<unknown> {
    const result = await this.client.callTool(authorization, request);
    if (result.isError) {
      const error = this.readMcpError(result);
      throw new McpIntegrationError(
        "MCP_TOOL_ERROR",
        error?.message ?? "The MCP tool could not complete the request.",
        error,
      );
    }
    if (result.structuredContent === undefined) {
      throw new McpIntegrationError(
        "MCP_INVALID_TOOL_RESULT",
        "The MCP tool returned no structured result.",
      );
    }
    return result.structuredContent;
  }

  private createAiTool(
    authorization: string,
    tool: GenieMcpTool,
  ): Tool {
    const validator = this.ajv.compile(tool.inputSchema);
    return dynamicTool({
      description: tool.description,
      inputSchema: jsonSchema(tool.inputSchema, {
        validate: (value) => {
          if (validator(value)) {
            return { success: true, value };
          }
          return {
            success: false,
            error: new Error(
              this.ajv.errorsText(validator.errors, {
                separator: "; ",
              }),
            ),
          };
        },
      }),
      execute: async (input) => {
        if (tool.name === "place_order" && this.options.allowPlaceOrder !== true) {
          throw new McpIntegrationError(
            "MCP_PLACE_ORDER_BLOCKED",
            "Order placement requires explicit application-level confirmation.",
          );
        }
        return this.callTool(authorization, {
          name: tool.name,
          arguments: input as Record<string, unknown>,
        });
      },
    });
  }

  private readMcpError(
    result: { structuredContent?: unknown; content?: Array<{ type: string; text?: string }> },
  ): { code?: string; message?: string } | undefined {
    const value = result.structuredContent;
    if (
      typeof value === "object" &&
      value !== null &&
      "error" in value &&
      typeof value.error === "object" &&
      value.error !== null
    ) {
      const error = value.error;
      return {
        code: "code" in error && typeof error.code === "string" ? error.code : undefined,
        message:
          "message" in error && typeof error.message === "string"
            ? error.message
            : undefined,
      };
    }
    for (const item of result.content ?? []) {
      if (item.type !== "text" || item.text === undefined) continue;
      try {
        const parsed: unknown = JSON.parse(item.text);
        if (
          typeof parsed === "object" &&
          parsed !== null &&
          "error" in parsed &&
          typeof parsed.error === "object" &&
          parsed.error !== null
        ) {
          return {
            code:
              "code" in parsed.error && typeof parsed.error.code === "string"
                ? parsed.error.code
                : undefined,
            message:
              "message" in parsed.error && typeof parsed.error.message === "string"
                ? parsed.error.message
                : undefined,
          };
        }
      } catch (error) {
        if (error instanceof SyntaxError) continue;
        throw error;
      }
    }
    return undefined;
  }
}
