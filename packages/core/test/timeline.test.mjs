import assert from "node:assert/strict";
import test from "node:test";
import {
  applyMentorEvent,
  closeLocalMentoringSession,
  createLocalMentoringTimeline
} from "../dist/index.js";

const problem = { platform: "leetcode", problemSlug: "two-sum" };
const startedAt = "2026-08-15T09:00:00.000Z";

function event(sessionId, eventId, eventType, occurredAt, payload) {
  return {
    schemaVersion: 2,
    eventId,
    sessionId,
    eventType,
    occurredAt,
    producer: "extension",
    producerVersion: "0.1.0",
    platform: "leetcode",
    ...(payload === undefined ? {} : { payload })
  };
}

test("creates independent attempts when a learner returns to the same problem", () => {
  const first = createLocalMentoringTimeline(problem, "attempt-1", startedAt);
  const second = createLocalMentoringTimeline(problem, "attempt-2", startedAt);
  assert.equal(first.session.problem.problemSlug, second.session.problem.problemSlug);
  assert.notEqual(first.session.sessionId, second.session.sessionId);
});

test("solves and closes sessions through explicit lifecycle transitions", () => {
  const active = createLocalMentoringTimeline(problem, "attempt-1", startedAt);
  const solved = applyMentorEvent(active, event("attempt-1", "accepted-1", "submission_result", "2026-08-15T09:05:00.000Z", { outcome: "accepted" })).timeline;
  assert.equal(solved.session.status, "solved");
  assert.equal(solved.session.closeReason, "solved");
  assert.throws(() => applyMentorEvent(solved, event("attempt-1", "later-1", "run_attempt", "2026-08-15T09:06:00.000Z")), /solved or closed/);

  const closed = closeLocalMentoringSession(createLocalMentoringTimeline(problem, "attempt-2", startedAt), "2026-08-15T09:06:00.000Z", "abandoned");
  assert.equal(closed.session.status, "closed");
  assert.equal(closed.session.closeReason, "abandoned");
});

test("ignores duplicate delivery without duplicating decisions, hints, or learner state", () => {
  const timeline = createLocalMentoringTimeline(problem, "attempt-1", startedAt);
  const manualRequest = event("attempt-1", "manual-1", "manual_hint_requested", "2026-08-15T09:01:00.000Z", { userInitiated: true });
  const first = applyMentorEvent(timeline, manualRequest);
  const duplicate = applyMentorEvent(first.timeline, manualRequest);
  assert.equal(first.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.decision.decisionId, first.decision.decisionId);
  assert.equal(duplicate.timeline.events.length, 1);
  assert.equal(duplicate.timeline.decisions.length, 1);
  assert.equal(duplicate.timeline.hints.length, 1);
});
