# Evaluation methodology

The framework selects 25 IDs from `data/intents/intents.json`. Deterministic checks exercise application behavior without measuring model quality. The full 25-intent end-to-end evaluation remains incomplete.

## Historical Gemini Report Integrity

The modified local main reports record 25/25 Gemini cases as passed. They also record zero Gemini requests started, zero provider responses, zero response IDs, zero token usage records and zero MCP tool records. The 25/25 result is unsupported and must not be treated as evidence of successful live Gemini execution.

The committed versions of the main reports remain in Git history and record zero Gemini passes. Preserve the local historical reports as they are.

The deterministic evaluation, food-rule checks and six-intent functional subset are distinct evidence. None establishes live Gemini success.

The bounded live evaluation was blocked by the $1 budget guard because its worst-case reservation exceeded the cap. Actual spend for the blocked evaluation was $0.

## Evidence

- **Food-rule checks** — The selected 25 profiles were checked against dishes in the isolated verification database. Results are in `scripts/evaluate/results/food-rules-2026-12-27T09-53-08-652Z/`. These checks did not invoke Gemini or MCP tools and are not 25 passed end-to-end intents.
- **Functional subset** — Six intents were run against the isolated database. See `scripts/evaluate/results/functional-subset-1798347138502.json` for the recorded scope and results.
- **Live Gemini** — No completed 25-intent live run is established. A bounded three-intent preflight stopped before any API request because its conservative reservation exceeded the $1 limit.

The main reports under `scripts/evaluate/results/` have historical changes. Files under `preliminary/` with the `.invalid-gemini` suffix are invalid preliminary model results and must not be counted as successful live evaluation. Preserve historical evidence when producing new reports.

## Budget preflight

The evaluation-only guard in `scripts/evaluate/gemini-budget.ts` reserves the model's published maximum input and 1,200 output tokens before each request. The bounded configuration allows two steps per intent and no retries. For three intents, six reservations total $1.9054368 at the recorded standard rates, above the $1 cap. The preflight therefore blocked execution. No live tokens or tool calls were recorded for that run.

The guard is for the bounded evaluation runner, not a spending limit on the production Genie service or the legacy evaluator. Its usage estimate is not a billing statement. Pricing and model limits must be checked before any future run.

The offline preflight and guard tests can be run without Gemini calls:

```powershell
node --import tsx scripts/evaluate/bounded-preflight.ts
node --import tsx --test scripts/evaluate/gemini-budget.test.ts
```

A blocked preflight exits nonzero. The existing full runner can create and remove temporary users and overwrite its default reports. Use only a dedicated disposable database and preserve historical reports before any authorized run. Live Gemini requires explicit cost approval.