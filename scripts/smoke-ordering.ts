import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import { AddressInfo } from "node:net";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createApp } from "../apps/commerce-api/src/app.js";
import { createMcpApp } from "../apps/mcp-server/src/app.js";
import { prisma } from "@twiggy/database";

async function listen(app: { listen: (...args: any[]) => Server }) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });
  return { server, url: "http://127.0.0.1:" + (server.address() as AddressInfo).port };
}

async function main() {
  if (!process.argv.includes("--run")) throw new Error("Pass --run to create isolated smoke-test data.");
  const commerce = await listen(createApp());
  process.env.COMMERCE_API_URL = commerce.url;
  process.env.ORDER_SIMULATOR_ENABLED = "false";
  const mcp = await listen(createMcpApp());
  let client: Client | undefined;
  async function request(path: string, method: string, body?: unknown) {
    const response = await fetch(commerce.url + path, {
      method, headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json() as any;
    if (!response.ok) throw new Error(path + " returned " + response.status + ": " + (data.error?.code ?? "request failed"));
    return data;
  }
  try {
    const email = "twiggy-smoke-" + randomUUID() + "@example.invalid";
    const password = randomUUID();
    await request("/api/auth/register", "POST", {
      email, password, name: "Twiggy smoke test", diet: "nonveg", allergens: [],
      city: "Bengaluru", deliveryAddress: "Smoke test address", defaultBudget: 2000,
    });
    const login = await request("/api/auth/login", "POST", { email, password });
    console.log("Dedicated user registered and signed in.");
    client = new Client({ name: "twiggy-order-smoke", version: "1.0.0" });
    const transport = new StreamableHTTPClientTransport(new URL(mcp.url + "/mcp"), {
      requestInit: { headers: { Authorization: "Bearer " + login.token } },
    });
    await client.connect(transport);
    const listed = await client.listTools();
    console.log("Discovered " + listed.tools.length + " MCP tools.");
    async function call(name: string, args: Record<string, unknown> = {}): Promise<any> {
      const result = await client!.callTool({ name, arguments: args });
      if (result.isError || !result.structuredContent) throw new Error(name + " failed");
      console.log(name + " passed");
      return result.structuredContent;
    }
    const restaurants = await call("search_restaurants", { city: "Bengaluru", limit: 100 });
    let dish: any;
    for (const restaurant of restaurants.data.filter((r: any) => r.isOpen)) {
      const menu = await call("get_menu", { restaurantId: restaurant.id, limit: 100 });
      dish = menu.data.find((d: any) => d.available && d.price > 0 && d.price <= 2000);
      if (dish) break;
    }
    if (!dish) throw new Error("No available test dish found.");
    await call("add_to_cart", { dishId: dish.dishId, quantity: 1 });
    await call("view_cart");
    const preview = await call("preview_order");
    if (preview.data.requiresAdditionalConfirmation) throw new Error("Unexpected high-value test order.");
    const order = await call("place_order", { confirmationId: preview.data.confirmationId });
    await call("track_order", { orderId: order.data.orderId });
    const cancelled = await call("cancel_order", { orderId: order.data.orderId });
    if (cancelled.data.status !== "CANCELLED") throw new Error("Cancellation did not complete.");
    console.log("Ordering smoke passed. Isolated test user and cancelled order retained.");
  } finally {
    await client?.close();
    await Promise.all([commerce.server, mcp.server].map(server => new Promise<void>(resolve => server.close(() => resolve()))));
    await prisma.$disconnect();
  }
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Smoke failed"); process.exitCode = 1; });
