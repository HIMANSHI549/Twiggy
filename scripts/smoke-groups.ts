import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createApp } from "../apps/commerce-api/src/app.js";
import { prisma } from "@twiggy/database";

async function main() {
  if (!process.argv.includes("--run")) throw new Error("Pass --run to create isolated group test data.");
  const server: Server = createApp().listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => { server.once("listening", resolve); server.once("error", reject); });
  const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  async function request(path: string, method = "GET", body?: unknown, token?: string): Promise<any> {
    const response = await fetch(base + path, {
      method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json() as any;
    if (!response.ok) throw new Error(path + " failed: " + response.status + " " + (data.error?.code ?? ""));
    return data;
  }
  async function user() {
    const result = await request("/api/auth/register", "POST", {
      email: "twiggy-group-smoke-" + randomUUID() + "@example.invalid", password: randomUUID(),
      name: "Group smoke member", diet: "nonveg", allergens: [], city: "Bengaluru",
      deliveryAddress: "Group smoke address", defaultBudget: 2000,
    });
    return result.token as string;
  }
  try {
    const organizer = await user();
    const member = await user();
    const restaurants = await request("/api/restaurants?city=Bengaluru&isOpen=true&limit=100");
    let restaurantId = "";
    let dishId = "";
    for (const restaurant of restaurants.data) {
      const menu = await request("/api/restaurants/" + restaurant.id + "/menu?limit=100", "GET", undefined, organizer);
      const dish = menu.data.find((d: any) => d.orderable && d.price > 0 && d.price <= 1000);
      if (dish) { restaurantId = restaurant.id; dishId = dish.id; break; }
    }
    if (!dishId) throw new Error("No suitable dish found.");
    const group = (await request("/api/groups", "POST", { restaurantId }, organizer)).data;
    await request("/api/groups/join", "POST", { inviteToken: group.inviteToken }, member);
    await request("/api/groups/" + group.id + "/items/" + dishId, "PUT", { quantity: 1 }, organizer);
    await request("/api/groups/" + group.id + "/items/" + dishId, "PUT", { quantity: 1 }, member);
    const shared = (await request("/api/groups/" + group.id, "GET", undefined, member)).data;
    if (shared.items.length !== 2) throw new Error("Shared cart did not include both members.");
    const preview = (await request("/api/groups/" + group.id + "/preview", "POST", {}, organizer)).data;
    if (preview.requiresAdditionalConfirmation) await request("/api/orders/confirm-high-value", "POST", { confirmationId: preview.confirmationId }, organizer);
    const order = (await request("/api/orders", "POST", { confirmationId: preview.confirmationId }, organizer)).data;
    if (order.items[0].quantity !== 2) throw new Error("Combined quantity was incorrect.");
    await request("/api/orders/" + order.id + "/track", "GET", undefined, organizer);
    const cancelled = (await request("/api/orders/" + order.id, "DELETE", undefined, organizer)).data;
    if (cancelled.status !== "CANCELLED") throw new Error("Cancellation failed.");
    const completed = (await request("/api/groups/" + group.id, "GET", undefined, organizer)).data;
    if (completed.status !== "PLACED") throw new Error("Group status did not update.");
    console.log("Group creation, join, shared cart, combined preview, placement, tracking and cancellation passed.");
    console.log("Isolated test users, group and cancelled order retained.");
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
    await prisma.$disconnect();
  }
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Group smoke failed"); process.exitCode = 1; });
