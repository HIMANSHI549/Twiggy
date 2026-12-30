import { spawn } from "node:child_process";
import http from "node:http";
import net from "node:net";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const names = ["commerce", "mcp", "genie"];
const webDirectory = path.join(root, "apps/web");

// Next owns the browser-facing API handlers. Direct API clients can still
// reach Commerce and Genie through their original paths.
function browserApiPath(pathname) {
  if (!pathname.startsWith("/api/")) return false;
  return [
    /^auth\/(login|logout|profile|register|session)$/,
    /^cart(\/items(\/[^/]+)?)?$/,
    /^checkout\/(confirm|preview)$/,
    /^genie\/(chat|confirm)$/,
    /^groups(\/.*)?$/,
    /^orders(\/[^/]+(\/track)?)?$/,
    /^(preferences|weather)$/,
  ].some((pattern) => pattern.test(pathname.slice(5)));
}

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
      : browserApiPath(path) && !request.headers.authorization
        ? "web"
      : path === "/api/genie" || path.startsWith("/api/genie/")
        ? "genie"
        : path.startsWith("/api/") ? "commerce" : "web";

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

export async function waitForServices(ports, { timeoutMs = 90000, signal } = {}) {
  const deadline = Date.now() + timeoutMs;
  const pending = new Set(Object.keys(ports));
  while (pending.size && Date.now() < deadline && !signal?.aborted) {
    await Promise.all([...pending].map((name) => new Promise((resolve) => {
      const socket = net.createConnection({ host: "127.0.0.1", port: ports[name] });
      const finish = (ready) => {
        socket.destroy();
        if (ready) pending.delete(name);
        resolve();
      };
      socket.once("connect", () => finish(true));
      socket.once("error", () => finish(false));
      socket.setTimeout(1000, () => finish(false));
    })));
    if (pending.size && !signal?.aborted) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  if (signal?.aborted) throw new Error("Startup cancelled.");
  if (pending.size) throw new Error("Services failed to become ready: " + [...pending].join(", "));
}

async function main() {
  const ports = {
    commerce: portValue(process.env.TWIGGY_COMMERCE_PORT, 4000),
    mcp: portValue(process.env.TWIGGY_MCP_PORT, 4001),
    genie: portValue(process.env.TWIGGY_GENIE_PORT, 4002),
    web: portValue(process.env.TWIGGY_WEB_PORT, 3000),
  };
  const publicPort = portValue(process.env.PORT, 10000);
  if (new Set([...Object.values(ports), publicPort]).size !== 5) {
    throw new Error("Public and internal ports must be distinct.");
  }

  const gateway = createGateway(ports);
  const children = new Set();
  const startup = new AbortController();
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
    startup.abort();
    if (gateway.listening) gateway.close();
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
  for (const name of [...names, "web"]) {
    const require = createRequire(path.join(webDirectory, "package.json"));
    const args = name === "web"
      ? [require.resolve("next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", String(ports.web)]
      : ["--import", "tsx", entries[name]];
    const child = spawn(process.execPath, args, {
      cwd: name === "web" ? webDirectory : root,
      stdio: "inherit",
      env: {
        ...process.env,
        PORT: String(ports[name]),
        MCP_PORT: String(ports.mcp),
        GENIE_PORT: String(ports.genie),
        TWIGGY_LISTEN_HOST: "127.0.0.1",
        COMMERCE_API_URL: "http://127.0.0.1:" + ports.commerce,
        GENIE_API_URL: "http://127.0.0.1:" + ports.genie,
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
  process.once("SIGTERM", () => stop(0));
  process.once("SIGINT", () => stop(0));
  try {
    await waitForServices(ports, { signal: startup.signal });
  } catch (error) {
    if (!stopping) {
      console.error(error.message);
      stop(1);
    }
    return;
  }
  if (stopping) return;
  gateway.listen(publicPort, "0.0.0.0", () => console.log("Twiggy combined backend listening on port " + publicPort));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
