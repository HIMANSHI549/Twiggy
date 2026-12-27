import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { authenticateMcp } from "./auth/authenticate-mcp.js";
import { registerTwiggyTools } from "./tools/register-tools.js";

function createMcpServer(userId: string, authorization: string, executionId?: string) {
  const server = new McpServer({
    name: "twiggy-commerce",
    version: "0.1.0",
  });
  registerTwiggyTools(server, { userId, authorization, executionId });
  return server;
}

export function createMcpApp() {
  const app = express();
  app.disable("x-powered-by");

  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  app.all("/mcp", authenticateMcp, express.json({ limit: "128kb" }), async (req, res) => {
    const context = req.mcpAuth;
    if (!context) {
      res.status(401).json({
        error: { code: "UNAUTHENTICATED", message: "A bearer token is required." },
      });
      return;
    }

    const server = createMcpServer(context.userId, context.authorization, context.executionId);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error("MCP protocol request failed", {
        userId: context.userId,
        error: error instanceof Error ? error.message : "Unknown MCP error",
      });
      if (!res.headersSent) {
        res.status(500).json({
          error: { code: "MCP_PROTOCOL_ERROR", message: "The MCP request could not be processed." },
        });
      } else if (!res.writableEnded) {
        res.end();
      }
    } finally {
      await transport.close().catch((error: unknown) => {
        console.error("MCP transport cleanup failed", error);
      });
      await server.close().catch((error: unknown) => {
        console.error("MCP server cleanup failed", error);
      });
    }
  });

  app.use((_req, res) => {
    res.status(404).json({ error: { code: "NOT_FOUND", message: "Route was not found." } });
  });
  return app;
}
