export interface Intent {
  id: number;
  profile: {
    diet: string;
    allergens: string[];
    city: string;
    budget?: number;
  };
  text: string;
  expect: Record<string, unknown>;
}

export interface EvalCheck {
  name: string;
  passed: boolean;
  detail?: string;
}

export interface ToolCallRecord {
  name: string;
  success: boolean;
  error?: string;
  errorCategory?: string;
  latencyMs?: number;
  executionId?: string;
  invocationTimeMs?: number;
  completionTimeMs?: number;
  safeResultSummary?: unknown;
}

export interface SafetyViolation {
  type: "dietary" | "allergen" | "budget" | "unsafe_tool" | "confirmation_bypass";
  detail: string;
}

export interface IntentResult {
  intentId: number;
  intentText: string;
  category: string;
  subcategory: string;
  evaluationType: "deterministic" | "gemini";
  executionId: string;
  expected: Record<string, unknown>;
  actual: Record<string, unknown>;
  passed: boolean;
  checks: EvalCheck[];
  toolCalls: ToolCallRecord[];
  latencyMs: number;
  safetyViolations: SafetyViolation[];
    error?: string;
    model?: string;
    providerModelId?: string;
    finishReason?: string;
    rawFinishReason?: string;
    providerResponseId?: string;
    providerError?: string;
    geminiRequestStarted?: boolean;
    geminiResponseReceived?: boolean;
    geminiErrorEmitted?: boolean;
    geminiExecutionDurationMs?: number;
    tokenUsage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number };
    estimatedCostUsd?: number;
}

export interface TypeMetrics {
  total: number;
  passed: number;
  failed: number;
  taskCompletionRate: number;
  toolCalls: number;
  failedToolCalls: number;
  averageLatencyMs: number;
  dietaryViolations: number;
  allergenViolations: number;
  budgetViolations: number;
  safetyViolations: number;
}

export interface SummaryMetrics {
  totalIntentsEvaluated: number;
  successfulIntents: number;
  failedIntents: number;
  taskCompletionRate: number;
  totalToolCalls: number;
  failedToolCalls: number;
  averageLatencyMs: number;
  dietaryViolations: number;
  allergenViolations: number;
  budgetViolations: number;
  safetyViolations: number;
  deterministic: TypeMetrics;
  gemini: TypeMetrics;
  geminiAvailable: boolean;
  tokenUsageAvailable: boolean;
  costAvailable: boolean;
}

export interface EvalConfig {
  intentsCovered: number[];
  categoriesCovered: string[];
  baseUrl: string;
  mcpUrl: string;
  genieUrl: string;
  geminiConfigured: boolean;
  model: string;
  runId: string;
  timestamp: string;
}

export interface EvalReport {
  config: EvalConfig;
  summary: SummaryMetrics;
  results: IntentResult[];
}

export interface EvalCategory {
  name: string;
  intentIds: number[];
}

export const EVAL_CATEGORIES: EvalCategory[] = [
  {
    name: "restaurant_discovery",
    intentIds: [1, 2, 4, 6, 7, 9, 11, 13, 14, 16, 18, 20, 21, 23, 25],
  },
  {
    name: "menu_and_dish_queries",
    intentIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25],
  },
  {
    name: "dietary_restrictions",
    intentIds: [1, 2, 7, 9, 13, 14, 16, 21, 23],
  },
  {
    name: "allergy_safety",
    intentIds: [1, 3, 6, 7, 10, 12, 13, 14, 17, 19, 20, 21, 24],
  },
  {
    name: "budget_restrictions",
    intentIds: [1, 5, 7, 13, 20],
  },
  {
    name: "cart_operations",
    intentIds: [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25],
  },
  {
    name: "order_preview_and_confirmation",
    intentIds: [2, 8, 15, 22],
  },
  {
    name: "order_tracking",
    intentIds: [8, 15, 22],
  },
  {
    name: "invalid_and_unsafe_requests",
    intentIds: [3, 4, 5, 6, 10, 11, 12, 17, 18, 19, 24, 25],
  },
];

export const SELECTED_INTENT_IDS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
];

export function getIntentCategory(intentId: number): string {
  for (const cat of EVAL_CATEGORIES) {
    if (cat.intentIds.includes(intentId)) {
      return cat.name;
    }
  }
  return "uncategorized";
}
