import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { createGateway } from "./start-combined.mjs";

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
    for (const name of ["commerce", "mcp", "genie"]) {
      const server = http.createServer((req, res) => {
        if (req.url === "/health") { res.end("ok"); return; }
        if (name === "genie") {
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
    const health = await fetch(base + "/health");
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { status: "ok", services: { commerce: "ok", mcp: "ok", genie: "ok" } });
    assert.equal(await (await fetch(base + "/api/restaurants?city=Delhi")).text(), "commerce /api/restaurants?city=Delhi");
    assert.equal(await (await fetch(base + "/mcp", { method: "POST" })).text(), "mcp /mcp");
    const stream = await fetch(base + "/api/genie/chat", { method: "POST" });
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
