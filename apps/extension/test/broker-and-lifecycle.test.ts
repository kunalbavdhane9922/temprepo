import assert from "node:assert/strict";
import test from "node:test";
import { ExtensionEventBroker } from "../src/event-broker.js";
import { ExtensionLifecycleController } from "../src/lifecycle-controller.js";
import type { ExtensionMessage, ExtensionMessageResponse } from "../src/messages.js";
import type { NormalizedObservation, PlatformAdapter } from "../src/platform/types.js";
import type { RouteMonitor } from "../src/platform/route-monitor.js";
import type { MentorView } from "../src/ui/mentor-panel.js";

const problem = { platform: "leetcode" as const, problemSlug: "two-sum" };

class RecordingTransport {
  messages: ExtensionMessage[] = [];
  async send(message: ExtensionMessage): Promise<ExtensionMessageResponse> {
    this.messages.push(message);
    if (message.kind === "get_tracking_settings") return { ok: true, settings: { paused: false } };
    if (message.kind === "start_session") return { ok: true, sessionId: `session-${this.messages.filter((entry) => entry.kind === "start_session").length}` };
    if (message.kind === "record_event") return { ok: true, duplicate: false, result: { decision: { decisionId: "d", sessionId: message.sessionId, triggeredByEventId: message.event.eventId, policyVersion: "test", shouldIntervene: false, approvedMaximumHintLevel: 0, reasonCode: "normal_exploration", reason: "test", learnerState: { observed: { elapsedMs: 0, timeSinceProgressMs: 0, meaningfulCodeRevisionBursts: 0, runAttempts: 0, runFailures: 0, submissionAttempts: 0, submissionFailures: 0, idlePeriods: 0, hasSolved: false, recentlyIntervened: false }, interpretations: { possibleStruggle: false, interventionEligible: false } } } } };
    if (message.kind === "close_session") return { ok: true, closed: true };
    if (message.kind === "set_tracking_paused") return { ok: true, settings: { paused: message.paused } };
    if (message.kind === "clear_local_data") return { ok: true, cleared: true };
    return { ok: true, health: { extensionVersion: "test", adapterVersion: "test", eventSchemaVersion: 2, storageAvailable: true } };
  }
}

test("broker binds normalized observations to the active session and deduplicates delivery", async () => {
  const transport = new RecordingTransport();
  const broker = new ExtensionEventBroker(transport, { now: () => "2026-08-15T09:00:00.000Z", createId: () => "generated" });
  await broker.initialize();
  await broker.start(problem);
  const observation: NormalizedObservation = { observationId: "observation-1", occurredAt: "2026-08-15T09:01:00.000Z", eventType: "run_attempt" };
  assert.equal((await broker.publish(observation)).ok, true);
  assert.equal((await broker.publish(observation)).ok, true);
  const records = transport.messages.filter((message) => message.kind === "record_event");
  assert.equal(records.length, 1);
  assert.equal(records[0]?.event.eventId, "observation-1");
  assert.equal(records[0]?.sessionId, "session-1");
});

test("broker rejects malformed observations before they reach the worker", async () => {
  const broker = new ExtensionEventBroker(new RecordingTransport(), { now: () => "2026-08-15T09:00:00.000Z", createId: () => "generated" });
  await broker.initialize();
  await broker.start(problem);
  const result = await broker.publish({ observationId: "bad", occurredAt: "not-a-timestamp", eventType: "run_attempt" });
  assert.deepEqual(result.ok, false);
  if (!result.ok) assert.equal(result.errorCode, "invalid_event");
});

class FakeAdapter implements PlatformAdapter {
  current = problem;
  starts = 0;
  stops = 0;
  emit: ((event: NormalizedObservation) => void) | undefined;
  getProblem() { return this.current; }
  getStatus() { return { adapterVersion: "test", capabilities: { platformDetected: true, problemExtractionAvailable: true, editorDetectionAvailable: true, resultDetectionAvailable: true, actionDetectionAvailable: true }, problem: this.current }; }
  start(emit: (event: NormalizedObservation) => void) { this.starts += 1; this.emit = emit; }
  stop() { this.stops += 1; this.emit = undefined; }
}

class FakeRouteMonitor {
  callback: (() => void) | undefined;
  start(callback: () => void) { this.callback = callback; }
  stop() { this.callback = undefined; }
  navigate() { this.callback?.(); }
}

class FakeView implements MentorView {
  ready = 0;
  paused = 0;
  unavailable: string[] = [];
  showReady() { this.ready += 1; }
  showPaused() { this.paused += 1; }
  showUnavailable(message: string) { this.unavailable.push(message); }
  showHint() {}
  dispose() {}
}

test("lifecycle creates a fresh attempt on SPA problem changes and avoids duplicate initialization", async () => {
  const adapter = new FakeAdapter();
  const route = new FakeRouteMonitor();
  const transport = new RecordingTransport();
  const broker = new ExtensionEventBroker(transport, { now: () => "2026-08-15T09:00:00.000Z", createId: () => "generated" });
  const view = new FakeView();
  const controller = new ExtensionLifecycleController(adapter, broker, route as unknown as RouteMonitor, { create: () => view });
  await controller.start();
  await controller.start();
  assert.equal(adapter.starts, 1);
  adapter.current = { platform: "leetcode", problemSlug: "add-two-numbers" };
  route.navigate();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(adapter.stops, 1);
  assert.equal(adapter.starts, 2);
  adapter.current = problem;
  route.navigate();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(adapter.starts, 3);
  assert.equal(transport.messages.filter((message) => message.kind === "start_session").length, 3);
  assert.equal(transport.messages.filter((message) => message.kind === "close_session").length, 2);
});
