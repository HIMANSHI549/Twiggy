export interface McpCallRecord {
  toolName: string;
  executionId: string | undefined;
  invocationTimeMs: number;
  completionTimeMs: number;
  latencyMs: number;
  success: boolean;
  error?: string;
  errorCategory?: string;
  safeResultSummary?: unknown;
}

interface RecordedMcpCall extends Omit<McpCallRecord, "latencyMs"> {
  latencyMs: number;
}

const records: RecordedMcpCall[] = [];

function safeToolResultSummary(toolName: string, output: unknown): unknown {
  const data =
    output !== null &&
    typeof output === "object" &&
    "data" in output
      ? (output as { data?: unknown }).data
      : output;

  const summary: Record<string, unknown> = { toolName };

  if (Array.isArray(data)) {
    summary.itemCount = data.length;
    return summary;
  }

  if (data !== null && typeof data === "object") {
    const record = data as Record<string, unknown>;
    if (typeof record.total === "number") summary.total = record.total;
    if (typeof record.status === "string") summary.status = record.status;
    if (typeof record.subtotal === "number") summary.subtotal = record.subtotal;
    if (typeof record.itemCount === "number") summary.itemCount = record.itemCount;
    if (typeof record.confirmationId === "string") summary.confirmationPresent = true;
    if (typeof record.orderId === "string") summary.orderPresent = true;
    return summary;
  }

  summary.ok = true;
  return summary;
}

export function recordMcpCall(record: Omit<McpCallRecord, "latencyMs">): void {
  records.push({ ...record, latencyMs: record.completionTimeMs - record.invocationTimeMs });
}

export function getMcpCallRecords(): McpCallRecord[] {
  return records.map(({ latencyMs, ...rest }) => ({ ...rest, latencyMs }));
}

export function getMcpCallRecordsByExecutionId(executionId: string): McpCallRecord[] {
  return getMcpCallRecords().filter((record) => record.executionId === executionId);
}

export function clearMcpCallRecords(): void {
  records.length = 0;
}

export { safeToolResultSummary };
