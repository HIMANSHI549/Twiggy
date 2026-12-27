import { randomUUID } from "node:crypto";
import { createServer, type Server } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import type { AddressInfo } from "node:net";
import { createApp } from "../apps/commerce-api/src/app.js";
import { prisma } from "@twiggy/database";

async function listen(server: Server) {
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  return "http://127.0.0.1:" + (server.address() as AddressInfo).port;
}

async function main() {
  if (!process.argv.includes("--run")) throw new Error("Pass --run to create isolated web test data.");
  const commerce = createApp().listen(0, "127.0.0.1");
  await new Promise<void>((resolve, reject) => { commerce.once("listening", resolve); commerce.once("error", reject); });
  const commerceUrl = "http://127.0.0.1:" + (commerce.address() as AddressInfo).port;
  process.env.COMMERCE_API_URL = commerceUrl;
  process.env.NODE_ENV = "production";
  let handler: ReturnType<ReturnType<typeof createRequire>> | undefined;
  const web = createServer((req, res) => { if (handler) void handler(req, res); else { res.statusCode = 503; res.end(); } });
  const webUrl = await listen(web);
  process.env.WEB_ORIGIN = webUrl;
  const requireWeb = createRequire(path.resolve("apps/web/package.json"));
  const next = requireWeb("next") as typeof import("next").default;
  const app = next({ dev: false, dir: path.resolve("apps/web"), hostname: "127.0.0.1", port: Number(new URL(webUrl).port) });
  try {
    await app.prepare();
    handler = app.getRequestHandler();
    function browser() {
      const cookies = new Map<string, string>();
      return async function request(route: string, method = "GET", body?: unknown): Promise<any> {
        const response = await fetch(webUrl + route, {
          method, redirect: "manual",
          headers: { "Content-Type": "application/json", Origin: webUrl,
            Cookie: [...cookies].map(([k,v]) => k + "=" + v).join("; ") },
          body: body === undefined ? undefined : JSON.stringify(body),
        });
        for (const cookie of response.headers.getSetCookie()) {
          const pair = cookie.split(";")[0];
          const index = pair.indexOf("=");
          if (index >= 0) cookies.set(pair.slice(0,index), pair.slice(index+1));
        }
        const json = await response.json() as any;
        if (!response.ok) throw new Error(route + " failed: " + response.status + " " + (json.error?.code ?? json.error?.message ?? ""));
        return json;
      };
    }
    const first = browser();
    const second = browser();
    async function register(request: ReturnType<typeof browser>) {
      const email = "twiggy-web-smoke-" + randomUUID() + "@example.invalid";
      const password = randomUUID();
      await request("/api/auth/register", "POST", { email, password, name: "Web smoke member", diet: "nonveg",
        allergens: [], city: "Bengaluru", deliveryAddress: "Web smoke address", defaultBudget: 2000 });
      await request("/api/auth/login", "POST", { email, password });
    }
    await register(first);
    const restaurants = await fetch(commerceUrl + "/api/restaurants?city=Bengaluru&isOpen=true&limit=100").then(r => r.json()) as any;
    let restaurantId = "";
    let dishId = "";
    for (const restaurant of restaurants.data) {
      const menu = await fetch(commerceUrl + "/api/restaurants/" + restaurant.id + "/menu?limit=100").then(r => r.json()) as any;
      const dish = menu.data.find((d: any) => d.orderable && d.price > 0 && d.price <= 1000);
      if (dish) { restaurantId = restaurant.id; dishId = dish.id; break; }
    }
    if (!dishId) throw new Error("No suitable dish found.");
    await first("/api/cart/items", "POST", { dishId, quantity: 1 });
    await first("/api/checkout/preview", "POST", {});
    const placed = (await first("/api/checkout/confirm", "POST", { confirmed: true })).data;
    await first("/api/orders/" + placed.orderId + "/track");
    await first("/api/orders/" + placed.orderId, "DELETE");
    await first("/api/preferences", "PUT", { favoriteDishes: [], favoriteRestaurants: [],
      favoriteCuisines: ["South Indian"], typicalBudget: 500, spiceLevel: 2 });
    const prefs = (await first("/api/preferences")).data;
    if (prefs.typicalBudget !== 500) throw new Error("Preferences were not saved.");
    await register(second);
    const group = (await first("/api/groups", "POST", { restaurantId })).data;
    await second("/api/groups/join", "POST", { inviteToken: group.inviteToken });
    await first("/api/groups/" + group.id + "/items/" + dishId, "PUT", { quantity: 1 });
    await second("/api/groups/" + group.id + "/items/" + dishId, "PUT", { quantity: 1 });
    await first("/api/checkout/preview", "POST", { groupOrderId: group.id });
    const combined = (await first("/api/checkout/confirm", "POST", { confirmed: true })).data;
    await first("/api/orders/" + combined.orderId + "/track");
    await first("/api/orders/" + combined.orderId, "DELETE");
    console.log("Web BFF personal and group ordering, preferences, tracking and cancellation passed.");
  } finally {
    await app.close();
    await Promise.all([commerce, web].map(server => new Promise<void>(resolve => server.close(() => resolve()))));
    await prisma.$disconnect();
  }
}
main().catch(error => { console.error(error instanceof Error ? error.message : "Web smoke failed"); process.exitCode = 1; });
