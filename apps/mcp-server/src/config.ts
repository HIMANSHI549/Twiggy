import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

dotenv.config({
  path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../.env"),
});

export function commerceApiBaseUrl(): URL {
  const rawUrl = process.env.COMMERCE_API_URL ?? "http://localhost:4000";
  const baseUrl = new URL(rawUrl);
  if (!["http:", "https:"].includes(baseUrl.protocol)) {
    throw new Error("COMMERCE_API_URL must use HTTP or HTTPS.");
  }
  return new URL(`${baseUrl.toString().replace(/\/+$/, "")}/`);
}

export function mcpPort(): number {
  const port = Number(process.env.MCP_PORT ?? 4001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("MCP_PORT must be a valid TCP port.");
  }
  return port;
}
