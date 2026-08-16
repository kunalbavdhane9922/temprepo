import assert from "node:assert/strict";
import test from "node:test";
import { ExtensionMessageCoordinator } from "../src/message-coordinator.js";
import { MemoryLocalTimelineStore } from "../src/storage/outbox.js";
import { MemoryTrackingSettingsStore } from "../src/storage/settings.js";

const start = "2026-08-15T09:00:00.000Z";
const problem = { platform: "leetcode", problemSlug: "two-sum" };

function coordinator(store = new MemoryLocalTimelineStore()) {
  return new ExtensionMessageCoordinator(store, new MemoryTrackingSettingsStore(), { extensionVersion: "0.1.0", adapterVersion: "test-adapter" });
}

test("worker coordinator persists events across a simulated worker restart and deduplicates them", async () => {
  const store = new MemoryLocalTimelineStore();
  const firstWorker = coordinator(store);
  const started = await firstWorker.handle({ kind: "start_session", problem, occurredAt: start });
  assert.equal(started.ok, true);
  if (!started.ok) return;
  const event = { schemaVersion: 2, eventId: "manual-1", eventType: "manual_hint_requested", occurredAt: "2026-08-15T09:01:00.000Z", payload: { userInitiated: true } };
  const first = await firstWorker.handle({ kind: "record_event", sessionId: started.sessionId, event });
  assert.equal(first.ok, true);
  const restartedWorker = coordinator(store);
  const duplicate = await restartedWorker.handle({ kind: "record_event", sessionId: started.sessionId, event });
  assert.equal(duplicate.ok, true);
  if (duplicate.ok && "duplicate" in duplicate) assert.equal(duplicate.duplicate, true);
  const restored = await store.loadTimeline(started.sessionId);
  assert.equal(restored?.events.length, 2);
  assert.equal(restored?.hints.length, 1);
});

test("coordinator handles malformed, unknown, stale, invalid, and paused messages explicitly", async () => {
  const worker = coordinator();
  const unknown = await worker.handle({ kind: "unexpected" });
  assert.equal(unknown.ok, false);
  if (!unknown.ok) assert.equal(unknown.errorCode, "unsupported_message");
  const stale = await worker.handle({ kind: "record_event", sessionId: "missing", event: {} });
  assert.equal(stale.ok, false);
  if (!stale.ok) assert.equal(stale.errorCode, "stale_session");
  const badStart = await worker.handle({ kind: "start_session", problem, occurredAt: "bad" });
  assert.equal(badStart.ok, false);
  if (!badStart.ok) assert.equal(badStart.errorCode, "malformed_message");
  const validStart = await worker.handle({ kind: "start_session", problem, occurredAt: start });
  if (!validStart.ok) throw new Error("Could not create session for invalid event test.");
  const invalidEvent = await worker.handle({ kind: "record_event", sessionId: validStart.sessionId, event: { schemaVersion: 2, eventId: "source-1", eventType: "code_change_summary", occurredAt: "2026-08-15T09:01:00.000Z", payload: { meaningful: true, burst: true, disguisedSource: "class Solution {}" } } });
  assert.equal(invalidEvent.ok, false);
  if (!invalidEvent.ok) assert.equal(invalidEvent.errorCode, "invalid_event");
  await worker.handle({ kind: "set_tracking_paused", paused: true });
  const paused = await worker.handle({ kind: "start_session", problem, occurredAt: start });
  assert.equal(paused.ok, false);
  if (!paused.ok) assert.equal(paused.errorCode, "tracking_paused");
});

test("storage has bounded event retention, outbox retries, and an explicit failure response", async () => {
  const store = new MemoryLocalTimelineStore({ maxEvents: 2, maxEventsPerSession: 2, maxSolvedSessions: 1, maxClosedSessions: 1, maxOutboxAttempts: 2 });
  const worker = coordinator(store);
  const started = await worker.handle({ kind: "start_session", problem, occurredAt: start });
  if (!started.ok) throw new Error("Could not start test session.");
  for (const [index, eventId] of ["run-1", "run-2", "run-3"].entries()) {
    await worker.handle({ kind: "record_event", sessionId: started.sessionId, event: { schemaVersion: 2, eventId, eventType: "run_attempt", occurredAt: `2026-08-15T09:0${index + 1}:00.000Z` } });
  }
  const retained = await store.loadTimeline(started.sessionId);
  assert.equal(retained?.events.length, 2);
  const outbox = await store.getPendingOutbox(10);
  assert.equal(outbox.length, 2);
  await store.markOutboxAttempt(outbox[0]!.eventId, "2026-08-15T09:10:00.000Z", false);
  await store.markOutboxAttempt(outbox[0]!.eventId, "2026-08-15T09:11:00.000Z", false);
  assert.equal((await store.getPendingOutbox(10)).some((entry) => entry.eventId === outbox[0]!.eventId), false);

  const failingWorker = coordinator(new MemoryLocalTimelineStore(undefined, true));
  const failure = await failingWorker.handle({ kind: "start_session", problem, occurredAt: start });
  assert.equal(failure.ok, false);
  if (!failure.ok) assert.equal(failure.errorCode, "storage_failure");
});
