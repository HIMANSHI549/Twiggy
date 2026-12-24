export type McpErrorCode =
  | "MCP_AUTHENTICATION_FAILED"
  | "MCP_CONNECTION_FAILED"
  | "MCP_REQUEST_TIMEOUT"
  | "MCP_TOOL_ERROR"
  | "MCP_INVALID_TOOL_RESULT"
  | "MCP_PLACE_ORDER_BLOCKED";

export class McpIntegrationError extends Error {
  constructor(
    readonly code: McpErrorCode,
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "McpIntegrationError";
  }
}

export function isAuthenticationError(error: unknown): boolean {
  return errorDetails(error).some((detail) =>
    /401|unauthorized|authentication|invalid token/i.test(detail),
  );
}

export function isTimeoutError(error: unknown): boolean {
  return errorDetails(error).some((detail) =>
    /timeout|timed out|abort/i.test(detail),
  );
}

export function getMcpToolErrorCode(error: McpIntegrationError): string | undefined {
  if (error.code !== "MCP_TOOL_ERROR") return undefined;
  const cause = error.cause;
  if (
    typeof cause === "object" &&
    cause !== null &&
    "code" in cause &&
    typeof cause.code === "string"
  ) {
    return cause.code;
  }
  return undefined;
}

function errorDetails(error: unknown, seen = new Set<unknown>()): string[] {
  if (error === null || error === undefined || seen.has(error)) return [];
  seen.add(error);
  if (typeof error !== "object") return [String(error)];

  const details: string[] = [];
  if ("message" in error && typeof error.message === "string") {
    details.push(error.message);
  }
  if ("status" in error && typeof error.status === "number") {
    details.push(String(error.status));
  }
  if ("code" in error && typeof error.code === "number") {
    details.push(String(error.code));
  }
  if ("cause" in error) {
    details.push(...errorDetails(error.cause, seen));
  }
  return details;
}
