import { spawn } from "node:child_process";
import http from "node:http";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const names = ["commerce", "mcp", "genie"];

function probe(port) {
  return new Promise((resolve) => {
    const request = http.get({ hostname: "127.0.0.1", port, path: "/health", timeout: 2000 }, (response) => {
      response.resume();
      resolve(response.statusCode === 200);
    });
    request.on("timeout", () => request.destroy());
    request.on("error", () => resolve(false));
  });
}

export function createGateway(ports) {
  return http.createServer(async (request, response) => {
    const path = (request.url ?? "/").split("?")[0];
    if (path === "/health" && request.method === "GET") {
      const states = await Promise.all(names.map((name) => probe(ports[name])));
      const services = Object.fromEntries(names.map((name, i) => [name, states[i] ? "ok" : "unavailable"]));
      response.writeHead(states.every(Boolean) ? 200 : 503, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ status: states.every(Boolean) ? "ok" : "unavailable", services }));
      return;
    }

    const target = path === "/mcp" || path.startsWith("/mcp/")
      ? "mcp"
      : path === "/api/genie" || path.startsWith("/api/genie/")
        ? "genie"
        : path.startsWith("/api/") ? "commerce" : null;
    if (!target) {
      response.writeHead(404);
      response.end();
      return;
    }

    const upstream = http.request({
      hostname: "127.0.0.1",
      port: ports[target],
      method: request.method,
      path: request.url,
      headers: request.headers,
    }, (incoming) => {
      response.writeHead(incoming.statusCode ?? 502, incoming.headers);
      incoming.on("error", () => response.destroy());
      incoming.pipe(response);
    });
    upstream.on("error", () => {
      if (response.headersSent) response.destroy();
      else {
        response.writeHead(502, { "Content-Type": "application/json" });
        response.end(JSON.stringify({ error: { code: "BACKEND_UNAVAILABLE", message: "The backend is unavailable." } }));
      }
    });
    request.on("aborted", () => upstream.destroy());
    response.on("close", () => {
      if (!response.writableEnded) upstream.destroy();
    });
    request.pipe(upstream);
  });
}

function portValue(value, fallback) {
  const port = Number(value ?? fallback);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid port configuration.");
  return port;
}

function main() {
  const ports = {
    commerce: portValue(process.env.TWIGGY_COMMERCE_PORT, 4000),
    mcp: portValue(process.env.TWIGGY_MCP_PORT, 4001),
    genie: portValue(process.env.TWIGGY_GENIE_PORT, 4002),
  };
  const publicPort = portValue(process.env.PORT, 10000);
  if (new Set([...Object.values(ports), publicPort]).size !== 4) {
    throw new Error("Public and internal ports must be distinct.");
  }

  const gateway = createGateway(ports);
  const children = new Set();
  let stopping = false;
  let exitCode = 0;
  let timer;
  function finish() {
    clearTimeout(timer);
    process.exit(exitCode);
  }
  function stop(code) {
    if (stopping) return;
    stopping = true;
    exitCode = code;
    gateway.close();
    for (const child of children) child.kill("SIGTERM");
    if (!children.size) finish();
    timer = setTimeout(() => {
      for (const child of children) child.kill("SIGKILL");
      finish();
    }, 8000);
    timer.unref();
  }

  const entries = {
    commerce: "apps/commerce-api/src/server.ts",
    mcp: "apps/mcp-server/src/server.ts",
    genie: "apps/genie/src/server.ts",
  };
  for (const name of names) {
    const child = spawn(process.execPath, ["--import", "tsx", entries[name]], {
      cwd: root,
      stdio: "inherit",
      env: {
        ...process.env,
        PORT: String(ports[name]),
        MCP_PORT: String(ports.mcp),
        GENIE_PORT: String(ports.genie),
        TWIGGY_LISTEN_HOST: "127.0.0.1",
        COMMERCE_API_URL: "http://127.0.0.1:" + ports.commerce,
        MCP_SERVER_URL: "http://127.0.0.1:" + ports.mcp + "/mcp",
      },
    });
    children.add(child);
    child.once("error", () => {
      children.delete(child);
      console.error("Could not start " + name + ".");
      if (!stopping) stop(1);
      else if (!children.size) finish();
    });
    child.once("exit", (code, signal) => {
      children.delete(child);
      if (!stopping) {
        console.error(name + " exited unexpectedly (" + (signal ?? code) + ").");
        stop(1);
      } else if (!children.size) finish();
    });
  }
  gateway.once("error", () => {
    console.error("Could not bind the combined HTTP server.");
    stop(1);
  });
  gateway.listen(publicPort, "0.0.0.0", () => console.log("Twiggy combined backend listening on port " + publicPort));
  process.once("SIGTERM", () => stop(0));
  process.once("SIGINT", () => stop(0));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) main();
