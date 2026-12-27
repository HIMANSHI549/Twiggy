import { writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { EvalReport, IntentResult, SummaryMetrics, TypeMetrics } from "./types.js";

export function computeSummary(
  deterministic: IntentResult[],
  gemini: IntentResult[],
  geminiConfigured: boolean,
): SummaryMetrics {
  const all = [...deterministic, ...gemini];
  const totalToolCalls = all.reduce((sum, r) => sum + r.toolCalls.length, 0);
  const failedToolCalls = all.reduce((sum, r) => sum + r.toolCalls.filter((t) => !t.success).length, 0);
  const totalLatency = all.reduce((sum, r) => sum + r.latencyMs, 0);
  const avgLatency = all.length > 0 ? Math.round(totalLatency / all.length) : 0;

  const tokenUsageAvailable = all.some(
    (r) => r.evaluationType === "gemini" && r.tokenUsage?.totalTokens !== undefined,
  );
  // Cost is only reported when reliable pricing and measured usage are both available.
  // No provider pricing table is integrated, so cost remains unavailable.
  const costAvailable = false;

  const dietaryViolations = all.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "dietary").length, 0);
  const allergenViolations = all.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "allergen").length, 0);
  const budgetViolations = all.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "budget").length, 0);
  const safetyViolations = all.reduce((sum, r) => sum + r.safetyViolations.length, 0);

  const computeTypeMetrics = (results: IntentResult[]): TypeMetrics => {
    const total = results.length;
    const passed = results.filter((r) => r.passed).length;
    const failed = total - passed;
    const toolCalls = results.reduce((sum, r) => sum + r.toolCalls.length, 0);
    const failedToolCalls = results.reduce((sum, r) => sum + r.toolCalls.filter((t) => !t.success).length, 0);
    const totalLatency = results.reduce((sum, r) => sum + r.latencyMs, 0);
    const avgLatency = total > 0 ? Math.round(totalLatency / total) : 0;
    const dietary = results.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "dietary").length, 0);
    const allergen = results.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "allergen").length, 0);
    const budget = results.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "budget").length, 0);
    const safety = results.reduce((sum, r) => sum + r.safetyViolations.length, 0);

    return {
      total,
      passed,
      failed,
      taskCompletionRate: total > 0 ? Math.round((passed / total) * 10000) / 100 : 0,
      toolCalls,
      failedToolCalls,
      averageLatencyMs: avgLatency,
      dietaryViolations: dietary,
      allergenViolations: allergen,
      budgetViolations: budget,
      safetyViolations: safety,
    };
  };

  return {
    totalIntentsEvaluated: all.length,
    successfulIntents: all.filter((r) => r.passed).length,
    failedIntents: all.filter((r) => !r.passed).length,
    taskCompletionRate: all.length > 0 ? Math.round((all.filter((r) => r.passed).length / all.length) * 10000) / 100 : 0,
    totalToolCalls,
    failedToolCalls,
    averageLatencyMs: avgLatency,
    dietaryViolations,
    allergenViolations,
    budgetViolations,
    safetyViolations,
    deterministic: computeTypeMetrics(deterministic),
    gemini: computeTypeMetrics(gemini),
    geminiAvailable: geminiConfigured,
    tokenUsageAvailable,
    costAvailable,
  };
}

export function generateJsonReport(report: EvalReport): string {
  return JSON.stringify(report, null, 2);
}

export function generateCsvReport(results: IntentResult[]): string {
  const headers = [
    "intentId",
    "evaluationType",
    "category",
    "subcategory",
    "executionId",
    "passed",
    "latencyMs",
    "toolCalls",
    "failedToolCalls",
    "safetyViolations",
    "model",
    "providerModelId",
    "providerResponseId",
    "finishReason",
    "inputTokens",
    "outputTokens",
    "totalTokens",
    "error",
  ];

  const rows = results.map((r) => [
    r.intentId,
    r.evaluationType,
    r.category,
    r.subcategory,
    r.executionId,
    r.passed,
    r.latencyMs,
    r.toolCalls.length,
    r.toolCalls.filter((t) => !t.success).length,
    r.safetyViolations.length,
    r.model ?? "",
    r.providerModelId ?? "",
    r.providerResponseId ?? "",
    r.finishReason ?? "",
    r.tokenUsage?.inputTokens ?? "",
    r.tokenUsage?.outputTokens ?? "",
    r.tokenUsage?.totalTokens ?? "",
    r.error ?? "",
  ]);

  const escapeCsv = (value: unknown): string => {
    const str = String(value ?? "");
    if (str.includes(",") || str.includes('"') || str.includes("\n")) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  return [headers.map(escapeCsv).join(","), ...rows.map((row) => row.map(escapeCsv).join(","))].join("\n");
}

export function generateSummaryText(report: EvalReport): string {
  const { config, summary } = report;
  const lines: string[] = [];
  lines.push("============================================================");
  lines.push("TWIGGY EVALUATION FRAMEWORK - SUMMARY REPORT");
  lines.push("============================================================");
  lines.push("");
  lines.push(`Run ID: ${config.runId}`);
  lines.push(`Timestamp: ${config.timestamp}`);
  lines.push(`Intents evaluated: ${config.intentsCovered.length} of 40`);
  lines.push(`Categories covered: ${config.categoriesCovered.join(", ")}`);
  lines.push(`Gemini configured: ${config.geminiConfigured ? "Yes" : "No (pending)"}`);
  lines.push(`Gemini model: ${config.model}`);
  lines.push("");
  lines.push("--- Overall Metrics ---");
  lines.push(`Total intents evaluated: ${summary.totalIntentsEvaluated}`);
  lines.push(`Successful intents: ${summary.successfulIntents}`);
  lines.push(`Failed intents: ${summary.failedIntents}`);
  lines.push(`Task completion rate: ${summary.taskCompletionRate}%`);
  lines.push(`Total tool calls: ${summary.totalToolCalls}`);
  lines.push(`Failed tool calls: ${summary.failedToolCalls}`);
  lines.push(`Average latency: ${summary.averageLatencyMs}ms`);
  lines.push(`Dietary violations: ${summary.dietaryViolations}`);
  lines.push(`Allergen violations: ${summary.allergenViolations}`);
  lines.push(`Budget violations: ${summary.budgetViolations}`);
  lines.push(`Safety violations: ${summary.safetyViolations}`);
  lines.push("");
  lines.push(`Token usage available: ${summary.tokenUsageAvailable}`);
  lines.push(`Cost tracking available: ${summary.costAvailable}`);
  lines.push("");
  lines.push("--- Deterministic Evaluation ---");
  lines.push(`Total: ${summary.deterministic.total}`);
  lines.push(`Passed: ${summary.deterministic.passed}`);
  lines.push(`Failed: ${summary.deterministic.failed}`);
  lines.push(`Task completion rate: ${summary.deterministic.taskCompletionRate}%`);
  lines.push(`Tool calls: ${summary.deterministic.toolCalls}`);
  lines.push(`Failed tool calls: ${summary.deterministic.failedToolCalls}`);
  lines.push(`Average latency: ${summary.deterministic.averageLatencyMs}ms`);
  lines.push(`Dietary violations: ${summary.deterministic.dietaryViolations}`);
  lines.push(`Allergen violations: ${summary.deterministic.allergenViolations}`);
  lines.push(`Budget violations: ${summary.deterministic.budgetViolations}`);
  lines.push(`Safety violations: ${summary.deterministic.safetyViolations}`);
  lines.push("");
  lines.push("--- Real Gemini Evaluation ---");
  lines.push(`Total: ${summary.gemini.total}`);
  lines.push(`Passed: ${summary.gemini.passed}`);
  lines.push(`Failed: ${summary.gemini.failed}`);
  lines.push(`Task completion rate: ${summary.gemini.taskCompletionRate}%`);
  lines.push(`Tool calls: ${summary.gemini.toolCalls}`);
  lines.push(`Failed tool calls: ${summary.gemini.failedToolCalls}`);
  lines.push(`Average latency: ${summary.gemini.averageLatencyMs}ms`);
  lines.push(`Gemini available: ${summary.geminiAvailable}`);
  lines.push(`Token usage available: ${summary.tokenUsageAvailable}`);
  lines.push(`Cost tracking available: ${summary.costAvailable}`);
  lines.push("");
  lines.push("--- Category Coverage ---");
  for (const cat of config.categoriesCovered) {
    lines.push(`  - ${cat}`);
  }
  lines.push("");
  lines.push("--- Per-Intent Results ---");
  for (const result of report.results) {
    const status = result.passed ? "PASS" : "FAIL";
    lines.push(`  [${status}] Intent ${result.intentId} (${result.evaluationType}): ${result.intentText.substring(0, 60)}...`);
    lines.push(`    Execution ID: ${result.executionId}`);
    if (result.model) {
      lines.push(`    Model: ${result.model}`);
    }
    if (result.finishReason) {
      lines.push(`    Finish reason: ${result.finishReason}`);
    }
    if (result.error) {
      lines.push(`    Error: ${result.error}`);
    }
    if (result.safetyViolations.length > 0) {
      lines.push(`    Safety violations: ${result.safetyViolations.map((v) => `${v.type}:${v.detail}`).join(", ")}`);
    }
    const failedChecks = result.checks.filter((c) => !c.passed);
    if (failedChecks.length > 0) {
      lines.push(`    Failed checks: ${failedChecks.map((c) => `${c.name}:${c.detail}`).join("; ")}`);
    }
  }
  lines.push("");
  lines.push("============================================================");

  return lines.join("\n");
}

export function writeReports(report: EvalReport, results: IntentResult[], outputDir: string): void {
  mkdirSync(outputDir, { recursive: true });

  const jsonReport = generateJsonReport(report);
  writeFileSync(join(outputDir, "eval-report.json"), jsonReport, "utf8");

  const csvReport = generateCsvReport(results);
  writeFileSync(join(outputDir, "eval-report.csv"), csvReport, "utf8");

  const summaryText = generateSummaryText(report);
  writeFileSync(join(outputDir, "eval-summary.txt"), summaryText, "utf8");
}
