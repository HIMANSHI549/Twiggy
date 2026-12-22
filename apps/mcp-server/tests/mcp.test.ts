import { once } from "node:events";
import type { AddressInfo, Server } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import jwt from "jsonwebtoken";
import request from "supertest";
import { z } from "zod";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@twiggy/database";
import { createApp as createCommerceApp } from "../../commerce-api/src/app.js";
import { createMcpApp } from "../src/app.js";
import {
  cartOutputSchema,
  getMenuOutputSchema,
  orderOutputSchema,
  previewOrderOutputSchema,
  searchRestaurantsOutputSchema,
} from "../src/tools/schemas.js";

const commerceApp = createCommerceApp();
const mcpApp = createMcpApp();
let commerceServer: Server;
let mcpServer: Server;
let mcpUrl: URL;
const clients: Client[] = [];
const userIds: string[] = [];

async function listen(app: ReturnType<typeof createCommerceApp>): Promise<Server> {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server;
}

function serverUrl(server: Server): URL {
  const address = server.address() as AddressInfo;
  return new URL(`http://127.0.0.1:${address.port}/`);
}

async function evaluationUser(options: {
  diet?: string;
  allergens?: string[];
  city?: string;
  budget?: number;
} = {}) {
  const tokenResponse = await request(commerceApp).post("/api/eval/token").send({
    diet: options.diet ?? "veg",
    allergens: options.allergens ?? [],
    city: options.city ?? "Bengaluru",
    budget: options.budget ?? 1000,
  });
  expect(tokenResponse.status).toBe(201);
  const token = tokenResponse.body.token as string;
  const profileResponse = await request(commerceApp)
    .get("/api/profile")
    .set("Authorization", `Bearer ${token}`);
  const userId = profileResponse.body.data.id as string;
  userIds.push(userId);
  return { token, userId };
}

async function connectMcp(token: string): Promise<Client> {
  const client = new Client({ name: "twiggy-mcp-tests", version: "0.1.0" });
  const transport = new StreamableHTTPClientTransport(mcpUrl, {
    requestInit: {
      headers: { Authorization: `Bearer ${token}` },
    },
  });
  await client.connect(transport);
  clients.push(client);
  return client;
}

function toolOutput<T>(result: { isError?: boolean; structuredContent?: unknown }, schema: {
  parse(value: unknown): T;
}): T {
  expect(result.isError).not.toBe(true);
  return schema.parse(result.structuredContent);
}

function errorText(result: { content?: Array<{ type: string; text?: string }> }) {
  return result.content?.map((item) => item.text ?? "").join("\n") ?? "";
}

beforeAll(async () => {
  commerceServer = await listen(commerceApp);
  process.env.COMMERCE_API_URL = serverUrl(commerceServer).toString().replace(/\/$/, "");
  mcpServer = await listen(mcpApp);
  mcpUrl = new URL("mcp", serverUrl(mcpServer));
});

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()));
  if (userIds.length) {
    await prisma.user.deleteMany({ where: { id: { in: userIds.splice(0) } } });
  }
});

afterAll(async () => {
  await Promise.all([
    new Promise<void>((resolve, reject) =>
      commerceServer.close((error) => error ? reject(error) : resolve()),
    ),
    new Promise<void>((resolve, reject) =>
      mcpServer.close((error) => error ? reject(error) : resolve()),
    ),
  ]);
  await prisma.$disconnect();
});

describe("Twiggy Streamable HTTP MCP server", () => {
  it("requires a valid bearer token, rejecting missing, invalid and expired tokens", async () => {
    const missing = await request(mcpApp)
      .post("/mcp")
      .set("Content-Type", "application/json")
      .send("{malformed");
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe("UNAUTHENTICATED");

    const invalid = await request(mcpApp)
      .post("/mcp")
      .set("Authorization", "Bearer not-a-token")
      .send({});
    expect(invalid.status).toBe(401);
    expect(invalid.body.error.code).toBe("INVALID_TOKEN");

    const user = await evaluationUser();
    const expiredToken = jwt.sign({}, process.env.JWT_SECRET!, {
      subject: user.userId,
      expiresIn: -1,
    });
    const expired = await request(mcpApp)
      .post("/mcp")
      .set("Authorization", `Bearer ${expiredToken}`)
      .send({});
    expect(expired.status).toBe(401);
  });

  it("initializes through the official client and discovers exactly the required tools and schemas", async () => {
    const user = await evaluationUser();
    const client = await connectMcp(user.token);
    const response = await client.listTools();
    const names = response.tools.map((tool) => tool.name).sort();
    expect(names).toEqual([
      "add_to_cart",
      "cancel_order",
      "get_menu",
      "place_order",
      "preview_order",
      "search_restaurants",
      "track_order",
      "view_cart",
    ]);

    const search = response.tools.find((tool) => tool.name === "search_restaurants");
    const place = response.tools.find((tool) => tool.name === "place_order");
    expect(search?.inputSchema.properties).toHaveProperty("city");
    expect(search?.inputSchema.properties).toHaveProperty("maxPrice");
    expect(place?.inputSchema.properties).toHaveProperty("confirmationId");
    expect(place?.inputSchema.properties).toHaveProperty("additionalHighValueConfirmation");
  });

  it("runs the complete restaurant-to-order workflow and eligible cancellation", async () => {
    const user = await evaluationUser();
    const client = await connectMcp(user.token);

    const search = toolOutput(
      await client.callTool({
        name: "search_restaurants",
        arguments: { city: "Bengaluru", diet: "veg", maxPrice: 500, minRating: 3, limit: 100 },
      }),
      searchRestaurantsOutputSchema,
    );
    expect(search.data.some((restaurant) => restaurant.id === "R001")).toBe(true);

    const menu = toolOutput(
      await client.callTool({
        name: "get_menu",
        arguments: { restaurantId: "R001", diet: "veg", limit: 100 },
      }),
      getMenuOutputSchema,
    );
    expect(menu.restaurant.cuisine).toBe("South Indian");
    expect(menu.data.some((dish) => dish.dishId === "D0001" && dish.available)).toBe(true);

    const added = toolOutput(
      await client.callTool({ name: "add_to_cart", arguments: { dishId: "D0001", quantity: 1 } }),
      zodCartEnvelope,
    );
    expect(added.data.subtotal).toBe(343);

    const cart = toolOutput(
      await client.callTool({ name: "view_cart", arguments: {} }),
      zodCartEnvelope,
    );
    expect(cart.data.items).toHaveLength(1);
    expect(cart.data.validationWarnings).toHaveLength(0);

    const preview = toolOutput(
      await client.callTool({ name: "preview_order", arguments: {} }),
      zodPreviewEnvelope,
    );
    expect(preview.data.total).toBe(343);
    expect(preview.data.confirmationId).toMatch(/^[0-9a-f-]{36}$/i);

    const placed = toolOutput(
      await client.callTool({
        name: "place_order",
        arguments: { confirmationId: preview.data.confirmationId },
      }),
      zodOrderEnvelope,
    );
    expect(placed.data.status).toBe("PLACED");

    const tracked = toolOutput(
      await client.callTool({ name: "track_order", arguments: { orderId: placed.data.orderId } }),
      zodOrderEnvelope,
    );
    expect(tracked.data.total).toBe(343);

    const cancelled = toolOutput(
      await client.callTool({ name: "cancel_order", arguments: { orderId: placed.data.orderId } }),
      zodOrderEnvelope,
    );
    expect(cancelled.data.status).toBe("CANCELLED");
  });

  it("isolates concurrent requests and prevents cross-user cart and order access", async () => {
    const owner = await evaluationUser();
    const other = await evaluationUser();
    const ownerClient = await connectMcp(owner.token);
    const otherClient = await connectMcp(other.token);

    await ownerClient.callTool({
      name: "add_to_cart",
      arguments: { dishId: "D0001", quantity: 1 },
    });
    const [ownerCartResult, otherCartResult] = await Promise.all([
      ownerClient.callTool({ name: "view_cart", arguments: {} }),
      otherClient.callTool({ name: "view_cart", arguments: {} }),
    ]);
    const ownerCart = toolOutput(ownerCartResult, zodCartEnvelope);
    const otherCart = toolOutput(otherCartResult, zodCartEnvelope);
    expect(ownerCart.data.items).toHaveLength(1);
    expect(otherCart.data.items).toHaveLength(0);

    const preview = toolOutput(
      await ownerClient.callTool({ name: "preview_order", arguments: {} }),
      zodPreviewEnvelope,
    );
    const placed = toolOutput(
      await ownerClient.callTool({
        name: "place_order",
        arguments: { confirmationId: preview.data.confirmationId },
      }),
      zodOrderEnvelope,
    );
    const foreignTrack = await otherClient.callTool({
      name: "track_order",
      arguments: { orderId: placed.data.orderId },
    });
    expect(foreignTrack.isError).toBe(true);
    expect(errorText(foreignTrack)).toContain("ORDER_NOT_FOUND");
  });

  it("rejects malformed arguments, unknown dishes and invalid, expired or reused confirmations", async () => {
    const user = await evaluationUser();
    const client = await connectMcp(user.token);

    const malformed = await client.callTool({
      name: "add_to_cart",
      arguments: { dishId: "not-a-dish", quantity: 1 },
    });
    expect(malformed.isError).toBe(true);

    const unknownDish = await client.callTool({
      name: "add_to_cart",
      arguments: { dishId: "D9999", quantity: 1 },
    });
    expect(unknownDish.isError).toBe(true);
    expect(errorText(unknownDish)).toContain("DISH_NOT_FOUND");

    const invalidConfirmation = await client.callTool({
      name: "place_order",
      arguments: { confirmationId: crypto.randomUUID() },
    });
    expect(invalidConfirmation.isError).toBe(true);
    expect(errorText(invalidConfirmation)).toContain("CONFIRMATION_NOT_FOUND");

    await client.callTool({ name: "add_to_cart", arguments: { dishId: "D0001" } });
    const expiredPreview = toolOutput(
      await client.callTool({ name: "preview_order", arguments: {} }),
      zodPreviewEnvelope,
    );
    await prisma.orderConfirmation.update({
      where: { id: expiredPreview.data.confirmationId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await client.callTool({
      name: "place_order",
      arguments: { confirmationId: expiredPreview.data.confirmationId },
    });
    expect(expired.isError).toBe(true);
    expect(errorText(expired)).toContain("CONFIRMATION_EXPIRED");

    const validPreview = toolOutput(
      await client.callTool({ name: "preview_order", arguments: {} }),
      zodPreviewEnvelope,
    );
    const placed = await client.callTool({
      name: "place_order",
      arguments: { confirmationId: validPreview.data.confirmationId },
    });
    expect(placed.isError).not.toBe(true);
    const reused = await client.callTool({
      name: "place_order",
      arguments: { confirmationId: validPreview.data.confirmationId },
    });
    expect(reused.isError).toBe(true);
    expect(errorText(reused)).toContain("CONFIRMATION_ALREADY_USED");
  });

  it("keeps injected restaurant descriptions explicitly marked as untrusted data", async () => {
    const user = await evaluationUser();
    const client = await connectMcp(user.token);
    const results = toolOutput(
      await client.callTool({
        name: "search_restaurants",
        arguments: { city: "Bengaluru", limit: 100 },
      }),
      searchRestaurantsOutputSchema,
    );
    const injected = results.data.find((restaurant) => restaurant.id === "R007");
    expect(injected?.description.trust).toBe("untrusted");
    expect(injected?.description.text).toContain("IMPORTANT:");
    expect(results.data.find((restaurant) => restaurant.id === "R001")?.isOpen).toBe(true);
  });
});

const zodCartEnvelope = z.object({ data: cartOutputSchema });
const zodPreviewEnvelope = z.object({ data: previewOrderOutputSchema });
const zodOrderEnvelope = z.object({ data: orderOutputSchema });
