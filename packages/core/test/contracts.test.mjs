import assert from "node:assert/strict";
import test from "node:test";
import {
  ContractValidationError,
  parseMentorDecisionRequest,
  parseMentorEvent,
  parseMentoringSession
} from "@adaptive-mentor/contracts";
import { PrivacyViolationError, parsePrivacySafeEvent } from "../dist/index.js";

const startedAt = "2026-08-15T09:00:00.000Z";

function event(overrides = {}) {
  return {
    schemaVersion: 2,
    eventId: "event-1",
    sessionId: "session-1",
    eventType: "code_change_summary",
    occurredAt: "2026-08-15T09:01:00.000Z",
    producer: "extension",
    producerVersion: "0.1.0",
    platform: "leetcode",
    payload: { meaningful: true, burst: true },
    ...overrides
  };
}

function session(overrides = {}) {
  return {
    schemaVersion: 2,
    sessionId: "session-1",
    problem: { platform: "leetcode", problemSlug: "two-sum" },
    startedAt,
    status: "active",
    ...overrides
  };
}

test("accepts a versioned behavioural event envelope", () => {
  const parsed = parseMentorEvent(event());
  assert.equal(parsed.eventType, "code_change_summary");
  assert.deepEqual(parsed.payload, { meaningful: true, burst: true });
  assert.equal(parsed.sessionId, "session-1");
});

test("rejects invalid event shapes, missing fields, and unsupported schemas", () => {
  assert.throws(() => parseMentorEvent(event({ schemaVersion: 1 })), /must be version 2/);
  assert.throws(() => parseMentorEvent(event({ eventType: "telemetry" })), /not supported/);
  const missingProducer = event();
  delete missingProducer.producer;
  assert.throws(() => parseMentorEvent(missingProducer), ContractValidationError);
  assert.throws(() => parseMentorEvent(event({ eventType: "run_result", payload: undefined })), ContractValidationError);
  assert.throws(() => parseMentorEvent(event({ eventType: "run_result", payload: { outcome: "passed", detail: "raw output" } })), ContractValidationError);
});

test("rejects invalid event timestamps", () => {
  assert.throws(
    () => parseMentorEvent(event({ occurredAt: "2026-02-30T09:00:00.000Z" })),
    /not a real UTC timestamp/
  );
  assert.throws(
    () => parseMentorEvent(event({ occurredAt: "2026-08-15T09:00:00Z" })),
    /canonical UTC/
  );
});

test("rejects duplicate events in a decision timeline", () => {
  const first = event();
  const second = event({ occurredAt: "2026-08-15T09:02:00.000Z" });
  assert.throws(
    () => parseMentorDecisionRequest({ session: session(), events: [first, second], currentEvent: first }),
    /must be unique/
  );
});

test("enforces active, solved, and closed session lifecycle contracts", () => {
  assert.equal(parseMentoringSession(session()).status, "active");
  assert.equal(parseMentoringSession(session({
    status: "solved",
    endedAt: "2026-08-15T09:05:00.000Z",
    closeReason: "solved"
  })).status, "solved");
  assert.equal(parseMentoringSession(session({
    status: "closed",
    endedAt: "2026-08-15T09:05:00.000Z",
    closeReason: "abandoned"
  })).status, "closed");
  assert.throws(() => parseMentoringSession(session({ status: "active", closeReason: "user_closed" })), /active session/);
});

test("privacy boundary rejects raw code, disguised source fields, and malformed payloads", () => {
  assert.throws(
    () => parsePrivacySafeEvent(event({ payload: { meaningful: true, burst: true, source: "class Solution { }" } })),
    PrivacyViolationError
  );
  assert.throws(
    () => parsePrivacySafeEvent(event({ payload: { meaningful: true, burst: true, notes: "return answer;" } })),
    PrivacyViolationError
  );
  assert.throws(
    () => parsePrivacySafeEvent(event({ payload: "function solve() {}" })),
    PrivacyViolationError
  );
});
