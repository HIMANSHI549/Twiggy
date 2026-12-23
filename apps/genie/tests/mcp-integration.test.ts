import { once } from "node:events";
import type { AddressInfo, Server } from "node:net";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createMcpApp } from "../../mcp-server/src/app.js";
import { createGenieApp } from "../src/app.js";
import { McpClient } from "../src/mcp/mcp-client.js";
import { McpToolAdapter } from "../src/mcp/tool-adapter.js";
import { loadGenieConfig } from "../src/config/env.js";
import type { GeminiStreamRunner } from "../src/services/ai-service.js";

const token = "Bearer exact-genie-test-token";
const authorizationHeaders: string[] = [];
let profileDelayMs = 0;

const commerceApp = express();
commerceApp.use(express.json());
commerceApp.use((req, _res, next) => {
  if (req.header("authorization")) {
    authorizationHeaders.push(req.header("authorization")!);
  }
  next();
});

commerceApp.get("/api/profile", (req, res) => {
  if (req.header("authorization") === "Bearer invalid-token") {
    res.status(401).json({
      error: { code: "INVALID_TOKEN", message: "The bearer token is invalid." },
    });
    return;
  }
  setTimeout(() => res.json({ data: { id: "user-genie-test" } }), profileDelayMs);
});

commerceApp.get("/api/restaurants", (_req, res) => {
  res.json({
    data: [{
      id: "R001",
      name: "Test Restaurant",
      city: "Bengaluru",
      cuisine: "South Indian",
      description: "Test description",
      latitude: 12.97,
      longitude: 77.59,
      rating: 4.5,
      openHours: "09:00-22:00",
      isOpen: true,
      priceBand: 2,
      deliveryEta: null,
    }],
    pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
  });
});

commerceApp.get("/api/restaurants/R001/menu", (_req, res) => {
  res.json({
    restaurant: { id: "R001", cuisine: "South Indian", isOpen: true },
    data: [{
      id: "D0001",
      restaurantId: "R001",
      name: "Test Dosa",
      vegType: "VEG",
      jainFriendly: false,
      veganStatus: "UNKNOWN",
      spiceLevel: 1,
      allergens: [],
      price: 343,
      prepMinutes: 15,
      rating: 4.5,
      deliveryEta: null,
      orderable: true,
    }],
    pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
  });
});

commerceApp.post("/api/cart/items", (_req, res) => {
  res.json({ data: cartResponse() });
});

commerceApp.get("/api/cart", (_req, res) => {
  res.json({ data: cartResponse() });
});

commerceApp.post("/api/orders/preview", (_req, res) => {
  res.status(201).json({
    data: {
      confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
      expiresAt: "2099-01-01T00:00:00.000Z",
      restaurant: { id: "R001", name: "Test Restaurant" },
      items: [{
        dishId: "D0001",
        name: "Test Dosa",
        quantity: 1,
        unitPrice: 343,
        lineTotal: 343,
      }],
      subtotal: 343,
      deliveryFee: 0,
      total: 343,
      deliveryAddress: "Test Address",
      deliveryEta: null,
      requiresAdditionalConfirmation: false,
    },
  });
});

commerceApp.post("/api/orders", (_req, res) => {
  res.status(201).json({ data: orderResponse("PLACED") });
});

commerceApp.get("/api/orders/:id/track", (_req, res) => {
  res.json({ data: orderResponse("ACCEPTED") });
});

commerceApp.delete("/api/orders/:id", (_req, res) => {
  res.json({ data: orderResponse("CANCELLED") });
});

function cartResponse() {
  return {
    id: "cart-test",
    items: [{
      id: "cart-item-test",
      dishId: "D0001",
      name: "Test Dosa",
      quantity: 1,
      unitPrice: 343,
      lineTotal: 343,
      restaurant: {
        id: "R001",
        name: "Test Restaurant",
        city: "Bengaluru",
        isOpen: true,
      },
      allergens: [],
    }],
    subtotal: 343,
    deliveryFee: 0,
    total: 343,
    validationWarnings: [],
  };
}

function orderResponse(status: string) {
  return {
    id: "order-test",
    status,
    subtotal: 343,
    deliveryFee: 0,
    total: 343,
    deliveryAddress: "Test Address",
    createdAt: "2026-12-23T12:00:00.000Z",
    restaurant: { id: "R001", name: "Test Restaurant" },
    items: [{
      dishId: "D0001",
      name: "Test Dosa",
      quantity: 1,
      unitPrice: 343,
    }],
  };
}

async function listen(app: express.Express): Promise<Server> {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server;
}

function serverUrl(server: Server): URL {
  const address = server.address() as AddressInfo;
  return new URL(`http://127.0.0.1:${address.port}/`);
}

async function close(server: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

describe("Genie MCP integration", () => {
  let commerceServer: Server;
  let mcpServer: Server;
  let mcpUrl: URL;
  let client: McpClient;

  beforeAll(async () => {
    commerceServer = await listen(commerceApp);
    process.env.COMMERCE_API_URL = serverUrl(commerceServer).toString().replace(/\/$/, "");
    mcpServer = await listen(createMcpApp());
    mcpUrl = new URL("mcp", serverUrl(mcpServer));
    process.env.MCP_SERVER_URL = mcpUrl.toString();
    client = new McpClient({
      serverUrl: mcpUrl.toString(),
      requestTimeoutMs: 3000,
    });
  });

  afterAll(async () => {
    await Promise.all([close(mcpServer), close(commerceServer)]);
  });

  it("discovers exactly the eight existing MCP tools and exposes them to the AI SDK", async () => {
    const tools = await client.discoverTools(token);
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      "add_to_cart",
      "cancel_order",
      "get_menu",
      "place_order",
      "preview_order",
      "search_restaurants",
      "track_order",
      "view_cart",
    ]);

    const adapter = new McpToolAdapter(client);
    const aiTools = await adapter.createAiTools(token);
    expect(Object.keys(aiTools).sort()).toEqual([
      "add_to_cart",
      "cancel_order",
      "get_menu",
      "place_order",
      "preview_order",
      "search_restaurants",
      "track_order",
      "view_cart",
    ]);
    expect(aiTools.place_order.execute).toBeTypeOf("function");
  });

  it("forwards the exact bearer token to MCP authentication and every tool request", async () => {
    authorizationHeaders.length = 0;
    const adapter = new McpToolAdapter(client);
    await adapter.callTool(token, {
      name: "view_cart",
      arguments: {},
    });
    expect(authorizationHeaders.length).toBeGreaterThanOrEqual(2);
    expect(authorizationHeaders.every((header) => header === token)).toBe(true);
  });

  it("executes all eight tools through the official MCP client", async () => {
    const calls = [
      { name: "search_restaurants", arguments: { city: "Bengaluru", limit: 5 } },
      { name: "get_menu", arguments: { restaurantId: "R001", limit: 5 } },
      { name: "add_to_cart", arguments: { dishId: "D0001", quantity: 1 } },
      { name: "view_cart", arguments: {} },
      { name: "preview_order", arguments: {} },
      {
        name: "place_order",
        arguments: {
          confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896",
        },
      },
      { name: "track_order", arguments: { orderId: "order-test" } },
      { name: "cancel_order", arguments: { orderId: "order-test" } },
    ] as const;

    for (const call of calls) {
      const result = await client.callTool(token, call);
      expect(result.isError).not.toBe(true);
      expect(result.structuredContent).toBeDefined();
    }
  });

  it("blocks place_order in the AI tool adapter", async () => {
    const adapter = new McpToolAdapter(client);
    const tools = await adapter.createAiTools(token);
    const placeOrder = tools.place_order;
    expect(placeOrder.execute).toBeTypeOf("function");
    await expect(placeOrder.execute?.(
      { confirmationId: "b8f21b8d-50ee-4ca7-a484-bdc0d66e4896" },
      { toolCallId: "test", messages: [] },
    )).rejects.toMatchObject({
      code: "MCP_PLACE_ORDER_BLOCKED",
    });
  });

  it("reports authentication failures, invalid arguments and tool errors", async () => {
    const invalidAuth = new McpClient({
      serverUrl: mcpUrl.toString(),
      requestTimeoutMs: 3000,
    });
    await expect(invalidAuth.discoverTools("Bearer invalid-token")).rejects.toMatchObject({
      code: "MCP_AUTHENTICATION_FAILED",
    });

    const adapter = new McpToolAdapter(client);
    await expect(adapter.callTool(token, {
      name: "add_to_cart",
      arguments: { dishId: "not-a-dish", quantity: 1 },
    })).rejects.toMatchObject({
      code: "MCP_TOOL_ERROR",
    });

    const unavailable = new McpClient({
      serverUrl: "http://127.0.0.1:1/mcp",
      requestTimeoutMs: 100,
    });
    await expect(unavailable.discoverTools(token)).rejects.toMatchObject({
      code: "MCP_CONNECTION_FAILED",
    });
  });

  it("reports MCP request timeouts", async () => {
    profileDelayMs = 250;
    const timeoutClient = new McpClient({
      serverUrl: mcpUrl.toString(),
      requestTimeoutMs: 100,
    });
    await expect(timeoutClient.discoverTools(token)).rejects.toMatchObject({
      code: "MCP_REQUEST_TIMEOUT",
    });
    profileDelayMs = 0;
  });

  it("returns discovered tool metadata through the independent Genie endpoint", async () => {
    const response = await request(createGenieApp())
      .get("/api/genie/tools")
      .set("Authorization", token);

    expect(response.status).toBe(200);
    expect(response.body.data.map((tool: { name: string }) => tool.name).sort()).toEqual([
      "add_to_cart",
      "cancel_order",
      "get_menu",
      "place_order",
      "preview_order",
      "search_restaurants",
      "track_order",
      "view_cart",
    ]);
  });

  it("runs restaurant, menu and cart operations through Gemini-style MCP tool execution", async () => {
    const fakeAiService: GeminiStreamRunner = {
      stream: (options) => ({
        fullStream: (async function* () {
          for (const name of [
            "search_restaurants",
            "get_menu",
            "add_to_cart",
            "view_cart",
            "preview_order",
          ]) {
            const tool = options.tools[name];
            if (!tool?.execute) throw new Error(`Missing tool ${name}`);
            const output = await tool.execute(
              name === "search_restaurants"
                ? { city: "Bengaluru", limit: 5 }
                : name === "get_menu"
                  ? { restaurantId: "R001", limit: 5 }
                  : name === "add_to_cart"
                    ? { dishId: "D0001", quantity: 1 }
                    : {},
              { toolCallId: `call-${name}`, messages: [] },
            );
            yield {
              type: "tool-result",
              toolCallId: `call-${name}`,
              toolName: name,
              input: {},
              output,
            };
          }
          yield { type: "text-delta", id: "text", text: "Order preview ready" };
        })(),
      }) as never,
    };
    const config = loadGenieConfig({
      MCP_SERVER_URL: mcpUrl.toString(),
      MCP_REQUEST_TIMEOUT_MS: "3000",
    });
    const app = createGenieApp({
      config,
      aiService: fakeAiService,
      mcpClient: client,
    });
    const response = await request(app)
      .post("/api/genie/chat")
      .set("Authorization", token)
      .send({
        messages: [{ role: "user", content: "Find and add a dosa" }],
      });

    expect(response.status).toBe(200);
    expect(response.text).toContain("search_restaurants");
    expect(response.text).toContain("get_menu");
    expect(response.text).toContain("add_to_cart");
    expect(response.text).toContain("view_cart");
    expect(response.text).toContain("preview_order");
    expect(response.text).toContain("Order preview ready");
  });

  it("does not expose place_order to Gemini-style tool execution", async () => {
    const fakeAiService: GeminiStreamRunner = {
      stream: (options) => ({
        fullStream: (async function* () {
          if ("place_order" in options.tools) {
            throw new Error("place_order was exposed");
          }
          yield { type: "text-delta", id: "text", text: "No placement tool" };
        })(),
      }) as never,
    };
    const app = createGenieApp({
      config: loadGenieConfig({
        MCP_SERVER_URL: mcpUrl.toString(),
        MCP_REQUEST_TIMEOUT_MS: "3000",
      }),
      aiService: fakeAiService,
      mcpClient: client,
    });
    const response = await request(app)
      .post("/api/genie/chat")
      .set("Authorization", token)
      .send({
        messages: [{ role: "user", content: "Place my order" }],
      });
    expect(response.status).toBe(200);
    expect(response.text).toContain("No placement tool");
    expect(response.text).not.toContain("place_order was exposed");
  });
});
