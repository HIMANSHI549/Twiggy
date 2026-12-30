import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createGateway, waitForServices } from "./start-combined.mjs";

async function listen(server) {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return server.address().port;
}
async function close(server) {
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

test("routes requests, reports health, and streams Genie responses", async () => {
  const servers = [];
  let gateway;
  try {
    const ports = {};
    for (const name of ["commerce", "mcp", "genie", "web"]) {
      const server = http.createServer((req, res) => {
        if (req.url === "/health") { res.end("ok"); return; }
        if (name === "web") {
          res.setHeader("Set-Cookie", ["session=example; Path=/", "other=example; Path=/"]);
          if (req.headers.cookie) res.setHeader("X-Test-Cookie", req.headers.cookie);
        }
        if (name === "genie" || (name === "web" && req.url === "/api/genie/chat")) {
          res.writeHead(200, { "Content-Type": "text/event-stream" });
          res.write("event: genie.message\ndata: first\n\n");
          setTimeout(() => res.end("event: genie.done\ndata: last\n\n"), 10);
          return;
        }
        res.end(name + " " + req.url);
      });
      servers.push(server);
      ports[name] = await listen(server);
    }
    gateway = createGateway(ports);
    const port = await listen(gateway);
    const base = "http://127.0.0.1:" + port;
    const home = await fetch(base + "/");
    assert.equal(await home.text(), "web /");
    assert.equal(home.headers.getSetCookie().length, 2);
    const cookie = await fetch(base + "/", { headers: { Cookie: "session=example" } });
    assert.equal(cookie.headers.get("x-test-cookie"), "session=example");
    assert.equal(await (await fetch(base + "/restaurants")).text(), "web /restaurants");
    assert.equal(await (await fetch(base + "/api/auth/session")).text(), "web /api/auth/session");
    assert.equal(await (await fetch(base + "/api/cart", { headers: { Authorization: "Bearer example" } })).text(), "commerce /api/cart");
    const health = await fetch(base + "/health");
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: "ok", services: { commerce: "ok", mcp: "ok", genie: "ok" } });
    assert.equal(await (await fetch(base + "/api/restaurants?city=Delhi")).text(), "commerce /api/restaurants?city=Delhi");
    assert.equal(await (await fetch(base + "/mcp", { method: "POST" })).text(), "mcp /mcp");
    const stream = await fetch(base + "/api/genie/chat", { method: "POST", headers: { Authorization: "Bearer example" } });
    assert.match(stream.headers.get("content-type"), /text\/event-stream/);
    const reader = stream.body.getReader();
    const first = await reader.read();
    assert.match(new TextDecoder().decode(first.value), /first/);
    let rest = "";
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      rest += new TextDecoder().decode(chunk.value);
    }
    assert.match(rest, /last/);
    const browserStream = await fetch(base + "/api/genie/chat", { method: "POST" });
    assert.match(browserStream.headers.get("content-type"), /text\/event-stream/);
    assert.match(await browserStream.text(), /first[\s\S]*last/);
  } finally {
    if (gateway) await close(gateway);
    await Promise.all(servers.map(close));
  }
});

test("health reports an unavailable child", async () => {
  const dead = http.createServer();
  const port = await listen(dead);
  await close(dead);
  const gateway = createGateway({ commerce: port, mcp: port, genie: port });
  const gatewayPort = await listen(gateway);
  try {
    const response = await fetch("http://127.0.0.1:" + gatewayPort + "/health");
    assert.equal(response.status, 503);
    assert.equal((await response.json()).services.genie, "unavailable");
  } finally { await close(gateway); }
});

test("GET / reaches the built Next.js production server", {
  skip: process.env.TEST_NEXT_PRODUCTION !== "1",
}, async () => {
  const web = fileURLToPath(new URL("../apps/web/", import.meta.url));
  const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
  const reservation = http.createServer();
  const webPort = await listen(reservation);
  await close(reservation);
  const child = spawn(process.execPath, [
    require.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", String(webPort),
  ], { cwd: web, stdio: "inherit" });
  const gateway = createGateway({ web: webPort });
  try {
    const gatewayPort = await listen(gateway);
    let response;
    for (let attempt = 0; attempt < 60; attempt++) {
      try {
        response = await fetch("http://127.0.0.1:" + gatewayPort + "/");
        if (response.status !== 502) break;
        await response.text();
        response = undefined;
        await new Promise((resolve) => setTimeout(resolve, 500));
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }
    assert.ok(response, "Next.js did not become reachable");
    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/html/);
    assert.match(await response.text(), /\/_next\//);
  } finally {
    await close(gateway);
    child.kill();
  }
});

test("startup waits for every service to listen", async () => {
  const first = http.createServer();
  const delayed = http.createServer();
  const firstPort = await listen(first);
  const delayedPort = await listen(delayed);
  await close(delayed);
  let timer;
  try {
    timer = setTimeout(() => delayed.listen(delayedPort, "127.0.0.1"), 100);
    await waitForServices({ commerce: firstPort, web: delayedPort }, { timeoutMs: 4000 });
    assert.equal(delayed.listening, true);
  } finally {
    clearTimeout(timer);
    if (delayed.listening) await close(delayed);
    await close(first);
  }
});

test("startup reports unavailable services and supports cancellation", async () => {
  const reservation = http.createServer();
  const port = await listen(reservation);
  await close(reservation);
  await assert.rejects(waitForServices({ web: port }, { timeoutMs: 50 }), /web/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(waitForServices({ web: port }, { signal: controller.signal }), /cancelled/);
});
