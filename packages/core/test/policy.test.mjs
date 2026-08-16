import assert from "node:assert/strict";
import test from "node:test";
import {
  createFallbackHint,
  evaluateMentorPolicy,
  validateStructuredHint
} from "../dist/index.js";

const start = "2026-08-15T09:00:00.000Z";
let sequence = 0;

function event(eventType, occurredAt, payload) {
  sequence += 1;
  return {
    schemaVersion: 2,
    eventId: `event-${sequence}`,
    sessionId: "session-1",
    eventType,
    occurredAt,
    producer: "extension",
    producerVersion: "0.1.0",
    platform: "leetcode",
    ...(payload === undefined ? {} : { payload })
  };
}

function session(overrides = {}) {
  return {
    schemaVersion: 2,
    sessionId: "session-1",
    problem: { platform: "leetcode", problemSlug: "two-sum" },
    startedAt: start,
    status: "active",
    ...overrides
  };
}

function decide(events, currentEvent = events.at(-1), sessionOverrides = {}) {
  return evaluateMentorPolicy({ session: session(sessionOverrides), events, currentEvent });
}

test("does not interrupt normal exploration and provides a deterministic decision ID", () => {
  const current = event("code_change_summary", "2026-08-15T09:04:00.000Z", { meaningful: true, burst: true });
  const result = decide([current]);
  assert.equal(result.shouldIntervene, false);
  assert.equal(result.approvedMaximumHintLevel, 0);
  assert.equal(result.reasonCode, "normal_exploration");
  assert.equal(result.decisionId, "decision:session-1:event-1:alpha-heuristic-v2");
});

test("honours an explicit request with a local fallback hint", () => {
  const current = event("manual_hint_requested", "2026-08-15T09:01:00.000Z", { userInitiated: true });
  const result = decide([current]);
  const hint = createFallbackHint(result);
  assert.equal(result.approvedMaximumHintLevel, 1);
  assert.equal(result.reasonCode, "manual_hint_request");
  assert.equal(hint?.decisionId, result.decisionId);
  assert.equal(hint?.content.title, "Conceptual nudge");
});

test("offers debugging guidance after repeated failed runs following activity", () => {
  const events = [
    event("code_change_summary", "2026-08-15T09:01:00.000Z", { meaningful: true, burst: true }),
    event("run_result", "2026-08-15T09:02:00.000Z", { outcome: "runtime_error" }),
    event("run_result", "2026-08-15T09:03:00.000Z", { outcome: "runtime_error" }),
    event("run_result", "2026-08-15T09:04:00.000Z", { outcome: "runtime_error" })
  ];
  const result = decide(events);
  assert.equal(result.approvedMaximumHintLevel, 4);
  assert.equal(result.reasonCode, "repeated_run_failures");
  assert.equal(result.learnerState.observed.meaningfulCodeRevisionBursts, 1);
});

test("uses a directional hint after repeated failed submissions", () => {
  const events = [
    event("submission_result", "2026-08-15T09:02:00.000Z", { outcome: "wrong_answer" }),
    event("submission_result", "2026-08-15T09:03:00.000Z", { outcome: "time_limit" }),
    event("submission_result", "2026-08-15T09:04:00.000Z", { outcome: "wrong_answer" })
  ];
  const result = decide(events);
  assert.equal(result.approvedMaximumHintLevel, 2);
  assert.equal(result.reasonCode, "repeated_submission_failures");
});

test("does not treat typing as progress during a sustained no-progress period", () => {
  const current = event("code_change_summary", "2026-08-15T09:30:00.000Z", { meaningful: true, burst: true });
  const result = decide([current]);
  assert.equal(result.approvedMaximumHintLevel, 1);
  assert.equal(result.reasonCode, "sustained_no_progress");
  assert.equal(result.learnerState.observed.timeSinceProgressMs, 30 * 60_000);
});

test("uses the configured inactivity threshold for one minimal check-in", () => {
  const current = event("idle_period", "2026-08-15T09:03:00.000Z", { durationSeconds: 90 });
  const result = decide([current]);
  assert.equal(result.approvedMaximumHintLevel, 1);
  assert.equal(result.reasonCode, "inactivity_threshold");
});

test("respects cooldown for automatic hints but lets a learner ask again", () => {
  const rendered = event("hint_rendered", "2026-08-15T09:04:20.000Z", {
    decisionId: "decision-prior",
    hintId: "hint-prior",
    level: 1
  });
  const automatic = event("run_result", "2026-08-15T09:04:30.000Z", { outcome: "runtime_error" });
  const automaticDecision = decide([rendered, automatic]);
  assert.equal(automaticDecision.reasonCode, "cooldown_active");
  const manual = event("manual_hint_requested", "2026-08-15T09:04:40.000Z", { userInitiated: true });
  assert.equal(decide([rendered, manual]).reasonCode, "manual_hint_request");
});

test("never intervenes for solved sessions or passive rendering events", () => {
  const solved = event("submission_result", "2026-08-15T09:05:00.000Z", { outcome: "accepted" });
  assert.equal(decide([solved], solved, {
    status: "solved",
    endedAt: "2026-08-15T09:05:00.000Z",
    closeReason: "solved"
  }).reasonCode, "session_solved");
  const rendered = event("hint_rendered", "2026-08-15T09:02:00.000Z", { decisionId: "decision-x", hintId: "hint-x", level: 1 });
  assert.equal(decide([rendered]).reasonCode, "non_intervention_event");
});

test("validates fallback/provider hints for level, shape, length, count, and code leakage", () => {
  const valid = { level: 1, title: "Think in invariants", guidance: ["Trace one small input."], reflectionQuestion: "What remains true?" };
  assert.deepEqual(validateStructuredHint(valid, 1), valid);
  assert.throws(() => validateStructuredHint({ ...valid, level: 3 }, 1), /exceeds/);
  assert.throws(() => validateStructuredHint({ ...valid, title: "x".repeat(101) }, 1), /at most 100/);
  assert.throws(() => validateStructuredHint({ ...valid, guidance: ["a", "b", "c", "d", "e"] }, 1), /one to four/);
  assert.throws(() => validateStructuredHint({ ...valid, reflectionQuestion: 42 }, 1), /must be a string/);
  assert.throws(() => validateStructuredHint({ ...valid, guidance: ["for (let i = 0; i < n; i++) {}"] }, 1), /implementation code/);
});
