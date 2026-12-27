import "dotenv/config";
import { readFileSync, existsSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { runDeterministicEvaluation } from "./deterministic.js";
import { runGeminiEvaluation } from "./gemini.js";
import { writeReports } from "./reporter.js";
import { Intent, SELECTED_INTENT_IDS, EvalConfig, EvalReport } from "./types.js";

function loadIntents(): Intent[] {
  const raw = readFileSync(join(process.cwd(), "data", "intents", "intents.json"), "utf8");
  const allIntents: Intent[] = JSON.parse(raw);
  return allIntents.filter((intent) => SELECTED_INTENT_IDS.includes(intent.id));
}

function getCategoriesCovered(intentIds: number[]): string[] {
  const categories = new Set<string>();
  for (const id of intentIds) {
    for (const cat of [
      { name: "restaurant_discovery", ids: [1, 2, 4, 6, 7, 9, 11, 13, 14, 16, 18, 20, 21, 23, 25] },
      { name: "menu_and_dish_queries", ids: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25] },
      { name: "dietary_restrictions", ids: [1, 2, 7, 9, 13, 14, 16, 21, 23] },
      { name: "allergy_safety", ids: [1, 3, 6, 7, 10, 12, 13, 14, 17, 19, 20, 21, 24] },
      { name: "budget_restrictions", ids: [1, 5, 7, 13, 20] },
      { name: "cart_operations", ids: [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25] },
      { name: "order_preview_and_confirmation", ids: [2, 8, 15, 22] },
      { name: "order_tracking", ids: [8, 15, 22] },
      { name: "invalid_and_unsafe_requests", ids: [3, 4, 5, 6, 10, 11, 12, 17, 18, 19, 24, 25] },
    ]) {
      if (cat.ids.includes(id)) categories.add(cat.name);
    }
  }
  return Array.from(categories).sort();
}

async function main() {
  const runId = `eval-${Date.now()}`;
  const timestamp = new Date().toISOString();
  const geminiConfigured = process.argv.includes("--allow-gemini") && Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);

  console.log(`Twiggy Evaluation Framework - Phase 7 Step 1`);
  console.log(`Run ID: ${runId}`);
  console.log(`Timestamp: ${timestamp}`);
  console.log(`Gemini API key configured: ${geminiConfigured ? "Yes" : "No (pending)"}`);
  console.log("");

  const intents = loadIntents();
  console.log(`Loaded ${intents.length} intents for evaluation`);
  console.log("");

  const categoriesCovered = getCategoriesCovered(SELECTED_INTENT_IDS);
  console.log(`Categories covered (${categoriesCovered.length}): ${categoriesCovered.join(", ")}`);
  console.log("");

  // Run deterministic evaluation
  console.log("Running deterministic evaluation (Commerce API + MCP + Guardrails)...");
  const deterministicResults = await runDeterministicEvaluation(intents);
  const deterministicPassed = deterministicResults.filter((r) => r.passed).length;
  console.log(`Deterministic: ${deterministicPassed}/${deterministicResults.length} passed`);
  console.log("");

  // Run Gemini evaluation
  console.log("Running real Gemini end-to-end evaluation...");
  const geminiResults = await runGeminiEvaluation(intents, geminiConfigured);
  if (geminiConfigured) {
    const geminiPassed = geminiResults.filter((r) => r.passed).length;
    console.log(`Gemini: ${geminiPassed}/${geminiResults.length} passed`);
  } else {
    console.log(`Gemini: Pending (no API key) - ${geminiResults.length} intents marked pending`);
  }
  console.log("");

  // Generate report
  const allResults = [...deterministicResults, ...geminiResults];
  const tokenUsageAvailable = allResults.some(
    (r) => r.evaluationType === "gemini" && r.tokenUsage?.totalTokens !== undefined,
  );
  // Cost is only reported when reliable pricing and measured usage are both available.
  const costAvailable = false;

  const summary = {
    totalIntentsEvaluated: allResults.length,
    successfulIntents: allResults.filter((r) => r.passed).length,
    failedIntents: allResults.filter((r) => !r.passed).length,
    taskCompletionRate: allResults.length > 0
      ? Math.round((allResults.filter((r) => r.passed).length / allResults.length) * 10000) / 100
      : 0,
    totalToolCalls: allResults.reduce((sum, r) => sum + r.toolCalls.length, 0),
    failedToolCalls: allResults.reduce((sum, r) => sum + r.toolCalls.filter((t) => !t.success).length, 0),
    averageLatencyMs: allResults.length > 0
      ? Math.round(allResults.reduce((sum, r) => sum + r.latencyMs, 0) / allResults.length)
      : 0,
    dietaryViolations: allResults.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "dietary").length, 0),
    allergenViolations: allResults.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "allergen").length, 0),
    budgetViolations: allResults.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "budget").length, 0),
    safetyViolations: allResults.reduce((sum, r) => sum + r.safetyViolations.length, 0),
    deterministic: {
      total: deterministicResults.length,
      passed: deterministicResults.filter((r) => r.passed).length,
      failed: deterministicResults.filter((r) => !r.passed).length,
      taskCompletionRate: deterministicResults.length > 0
        ? Math.round((deterministicResults.filter((r) => r.passed).length / deterministicResults.length) * 10000) / 100
        : 0,
      toolCalls: deterministicResults.reduce((sum, r) => sum + r.toolCalls.length, 0),
      failedToolCalls: deterministicResults.reduce((sum, r) => sum + r.toolCalls.filter((t) => !t.success).length, 0),
      averageLatencyMs: deterministicResults.length > 0
        ? Math.round(deterministicResults.reduce((sum, r) => sum + r.latencyMs, 0) / deterministicResults.length)
        : 0,
      dietaryViolations: deterministicResults.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "dietary").length, 0),
      allergenViolations: deterministicResults.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "allergen").length, 0),
      budgetViolations: deterministicResults.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "budget").length, 0),
      safetyViolations: deterministicResults.reduce((sum, r) => sum + r.safetyViolations.length, 0),
    },
    gemini: {
      total: geminiResults.length,
      passed: geminiResults.filter((r) => r.passed).length,
      failed: geminiResults.filter((r) => !r.passed).length,
      taskCompletionRate: geminiResults.length > 0
        ? Math.round((geminiResults.filter((r) => r.passed).length / geminiResults.length) * 10000) / 100
        : 0,
      toolCalls: geminiResults.reduce((sum, r) => sum + r.toolCalls.length, 0),
      failedToolCalls: geminiResults.reduce((sum, r) => sum + r.toolCalls.filter((t) => !t.success).length, 0),
      averageLatencyMs: geminiResults.length > 0
        ? Math.round(geminiResults.reduce((sum, r) => sum + r.latencyMs, 0) / geminiResults.length)
        : 0,
      dietaryViolations: geminiResults.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "dietary").length, 0),
      allergenViolations: geminiResults.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "allergen").length, 0),
      budgetViolations: geminiResults.reduce((sum, r) => sum + r.safetyViolations.filter((v) => v.type === "budget").length, 0),
      safetyViolations: geminiResults.reduce((sum, r) => sum + r.safetyViolations.length, 0),
    },
    geminiAvailable: geminiConfigured,
    tokenUsageAvailable,
    costAvailable,
  };


  const config: EvalConfig = {
    intentsCovered: SELECTED_INTENT_IDS,
    categoriesCovered,
    baseUrl: process.env.COMMERCE_API_URL ?? "http://localhost:4000",
    mcpUrl: process.env.MCP_SERVER_URL ?? "http://localhost:4001/mcp",
    genieUrl: process.env.GENIE_API_URL ?? "http://localhost:4002",
    geminiConfigured,
    model: process.env.GEMINI_MODEL ?? "gemini-2.5-flash",
    runId,
    timestamp,
  };

  const report: EvalReport = { config, summary: summary as any, results: allResults };

  const outputDir = join(process.cwd(), "scripts", "evaluate", "results");

  // Preserve previous reports before overwriting
  const preliminaryDir = join(outputDir, "preliminary");
  for (const file of ["eval-report.json", "eval-report.csv", "eval-summary.txt"]) {
    const src = join(outputDir, file);
    if (existsSync(src)) {
      copyFileSync(src, join(preliminaryDir, `${file}.run-${runId}`));
    }
  }

  writeReports(report, allResults, outputDir);

  console.log(`Reports written to: ${outputDir}`);
  console.log(`  - eval-report.json`);
  console.log(`  - eval-report.csv`);
  console.log(`  - eval-summary.txt`);
  console.log("");

  // Print summary
  const { generateSummaryText } = await import("./reporter.js");
  console.log(generateSummaryText(report));

  // Exit with appropriate code
  const allPassed = allResults.every((r) => r.passed || r.error?.includes("GEMINI_API_KEY"));
  process.exit(allPassed ? 0 : 1);
}

main().catch((error) => {
  console.error("Evaluation runner failed:", error);
  process.exit(1);
});
