import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import {
  CallToolResultSchema,
  type CallToolResult,
  type Tool,
} from "@modelcontextprotocol/sdk/types.js";
import {
  isAuthenticationError,
  isTimeoutError,
  McpIntegrationError,
} from "./errors.js";

export interface McpClientOptions {
  serverUrl: string;
  requestTimeoutMs: number;
}

export interface McpToolCall {
  name: string;
  arguments: Record<string, unknown>;
}

export class McpClient {
  constructor(private readonly options: McpClientOptions) {}

  async discoverTools(authorization: string): Promise<Tool[]> {
    return this.withClient(authorization, async (client) => {
      try {
        const response = await client.listTools(undefined, {
          timeout: this.options.requestTimeoutMs,
          maxTotalTimeout: this.options.requestTimeoutMs,
        });
        return response.tools;
      } catch (error) {
        throw this.mapRequestError(error);
      }
    });
  }

  async callTool(
    authorization: string,
    request: McpToolCall,
    executionId?: string,
  ): Promise<CallToolResult> {
    return this.withClient(authorization, async (client) => {
      try {
        const result = await client.callTool(request, undefined, {
          timeout: this.options.requestTimeoutMs,
          maxTotalTimeout: this.options.requestTimeoutMs,
        });
        return CallToolResultSchema.parse(result);
      } catch (error) {
        throw this.mapRequestError(error);
      }
    }, executionId);
  }

  private async withClient<T>(
    authorization: string,
    callback: (client: Client) => Promise<T>,
    executionId?: string,
  ): Promise<T> {
    const client = new Client({
      name: "twiggy-genie",
      version: "0.1.0",
    });
    const headers: Record<string, string> = {
      Authorization: authorization,
    };
    if (executionId) {
      headers["x-execution-id"] = executionId;
    }
    const transport = new StreamableHTTPClientTransport(
      new URL(this.options.serverUrl),
      {
        requestInit: {
          headers,
          signal: AbortSignal.timeout(this.options.requestTimeoutMs),
        },
      },
    );

    try {
      await client.connect(transport);
      return await callback(client);
    } catch (error) {
      if (error instanceof McpIntegrationError) throw error;
      throw this.mapRequestError(error);
    } finally {
      await client.close().catch(() => undefined);
    }
  }

  private mapRequestError(error: unknown): McpIntegrationError {
    if (isAuthenticationError(error)) {
      return new McpIntegrationError(
        "MCP_AUTHENTICATION_FAILED",
        "The MCP server rejected the bearer token.",
        error,
      );
    }
    if (isTimeoutError(error)) {
      return new McpIntegrationError(
        "MCP_REQUEST_TIMEOUT",
        "The MCP request timed out.",
        error,
      );
    }
    return new McpIntegrationError(
      "MCP_CONNECTION_FAILED",
      "The MCP server could not be reached.",
      error,
    );
  }
}
