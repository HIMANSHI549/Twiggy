import test from "node:test";
import assert from "node:assert/strict";
import {
  GeminiBudgetGuard, EVAL_MODEL, MAX_INPUT_TOKENS, MAX_OUTPUT_TOKENS, costNanoUsd,
} from "./gemini-budget.js";

test("the complete six-call plan is rejected before dispatch", () => {
  const guard = new GeminiBudgetGuard(EVAL_MODEL);
  assert.throws(() => guard.assertPlan(3, 2), /exceeds/);
  assert.equal(guard.snapshot().calls, 0);
});

test("reservations stop before the cap even when usage is missing", () => {
  const guard = new GeminiBudgetGuard(EVAL_MODEL);
  for (let i = 0; i < 3; i++) guard.reserveCall();
  assert.throws(() => guard.reserveCall(), /exhausted/);
  assert.equal(guard.snapshot().reservedUsd, 0.9527184);
});

test("usage includes output and reasoning tokens supplied by the provider", () => {
  const guard = new GeminiBudgetGuard(EVAL_MODEL);
  guard.reserveCall();
  guard.recordUsage(1000, 100);
  assert.equal(guard.snapshot().estimatedUsageUsd, 0.00055);
  assert.throws(() => guard.recordUsage(1, 1));
  assert.throws(() => costNanoUsd(-1, 0));
  assert.throws(() => new GeminiBudgetGuard("unknown-model"));
});

test("a request without the output limit is never dispatched", async () => {
  const guard = new GeminiBudgetGuard(EVAL_MODEL);
  let dispatched = false;
  const guarded = guard.wrapFetch((async () => {
    dispatched = true;
    return new Response();
  }) as typeof fetch);
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" +
    EVAL_MODEL + ":streamGenerateContent?alt=sse";
  await assert.rejects(guarded(url, { method: "POST", body: "{}" }), /output limit/);
  assert.equal(dispatched, false);
  assert.equal(guard.snapshot().calls, 0);
  assert.throws(() => guard.recordUsage(MAX_INPUT_TOKENS + 1, MAX_OUTPUT_TOKENS));
});

test("valid requests reserve before the fetch is invoked", async () => {
  const guard = new GeminiBudgetGuard(EVAL_MODEL);
  const guarded = guard.wrapFetch((async () => {
    assert.equal(guard.snapshot().calls, 1);
    return new Response("offline");
  }) as typeof fetch);
  await guarded("https://generativelanguage.googleapis.com/v1beta/models/" +
    EVAL_MODEL + ":streamGenerateContent?alt=sse", {
      method: "POST", body: JSON.stringify({ generationConfig: { maxOutputTokens: 1200 } }),
    });
});