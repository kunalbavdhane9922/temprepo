import assert from "node:assert/strict";
import test from "node:test";
import {
  LeetCodeAdapter,
  normalizeLeetCodeAction,
  normalizeLeetCodeResult,
  problemFromLeetCodeUrl
} from "../src/platform/leetcode-adapter.js";
import { leetCodeFixtures } from "./fixtures.js";

class FixtureElement {
  listeners = new Map<string, EventListener>();
  constructor(readonly textContent: string | null, readonly attributes: Record<string, string> = {}) {}
  matches(selector: string): boolean { return this.attributes.selector === selector; }
  closest(selector: string): FixtureElement | null {
    if (selector === "button, [role='button']") return this;
    return this.matches(selector) ? this : null;
  }
  querySelector(_selector: string): FixtureElement | null { return null; }
  getAttribute(name: string): string | null { return this.attributes[name] ?? null; }
  addEventListener(type: string, listener: EventListener): void { this.listeners.set(type, listener); }
  removeEventListener(type: string): void { this.listeners.delete(type); }
}

class FixtureDocument {
  body = new FixtureElement("");
  listeners = new Map<string, EventListener>();
  constructor(readonly values: Record<string, string>) {}
  querySelector(selector: string): FixtureElement | null {
    return selector in this.values ? new FixtureElement(this.values[selector]) : null;
  }
  addEventListener(type: string, listener: EventListener): void { this.listeners.set(type, listener); }
  removeEventListener(type: string): void { this.listeners.delete(type); }
}

test("recognizes valid LeetCode problem routes and stable route identity", () => {
  const fixture = leetCodeFixtures.normalProblem;
  const document = new FixtureDocument(fixture.selectors as Record<string, string>);
  assert.deepEqual(problemFromLeetCodeUrl(fixture.url, document as unknown as Document), {
    platform: "leetcode",
    problemSlug: "two-sum",
    title: "1. Two Sum",
    difficulty: "easy"
  });
  assert.equal(problemFromLeetCodeUrl("https://leetcode.com/problems/Two-Sum/"), undefined);
  assert.equal(problemFromLeetCodeUrl("https://example.test/problems/two-sum/"), undefined);
  assert.equal(problemFromLeetCodeUrl("https://leetcode.com/problemset/"), undefined);
});

test("handles SPA fixture and optional metadata without weakening identity", () => {
  const afterNavigation = leetCodeFixtures.afterSpaNavigation;
  const missing = leetCodeFixtures.missingMetadata;
  assert.equal(problemFromLeetCodeUrl(afterNavigation.url, new FixtureDocument(afterNavigation.selectors as Record<string, string>) as unknown as Document)?.problemSlug, "add-two-numbers");
  const extracted = problemFromLeetCodeUrl(missing.url, new FixtureDocument(missing.selectors as Record<string, string>) as unknown as Document);
  assert.equal(extracted?.problemSlug, "valid-parentheses");
  assert.equal(extracted?.difficulty, "unknown");
});

test("normalizes result text immediately to bounded enums", () => {
  assert.deepEqual(normalizeLeetCodeResult("Accepted", "submit"), { eventType: "submission_result", payload: { outcome: "accepted" } });
  assert.deepEqual(normalizeLeetCodeResult("Wrong Answer", "submit"), { eventType: "submission_result", payload: { outcome: "wrong_answer" } });
  assert.deepEqual(normalizeLeetCodeResult("Time Limit Exceeded", "submit"), { eventType: "submission_result", payload: { outcome: "time_limit" } });
  assert.deepEqual(normalizeLeetCodeResult(leetCodeFixtures.changedResultContainer.text, "run"), { eventType: "run_result", payload: { outcome: "runtime_error" } });
  assert.deepEqual(normalizeLeetCodeResult("unrecognized result", "run"), { eventType: "run_result", payload: { outcome: "unknown" } });
  assert.equal(normalizeLeetCodeResult("unrecognized result", undefined), undefined);
});

test("normalizes actions through stable selectors, accessibility, then scoped text fallback", () => {
  const stable = new FixtureElement("", { selector: "[data-cy='run-code-btn']" });
  const accessible = new FixtureElement("", { "aria-label": "Submit" });
  const fallback = new FixtureElement(leetCodeFixtures.changedButtonLabel.text, { "aria-label": leetCodeFixtures.changedButtonLabel.ariaLabel });
  assert.equal(normalizeLeetCodeAction(stable as unknown as Element), "run");
  assert.equal(normalizeLeetCodeAction(accessible as unknown as Element), "submit");
  assert.equal(normalizeLeetCodeAction(fallback as unknown as Element), "run");
});

test("reports adapter capabilities without starting live observers", () => {
  const fixture = leetCodeFixtures.normalProblem;
  const document = new FixtureDocument(fixture.selectors as Record<string, string>);
  const adapter = new LeetCodeAdapter(document as unknown as Document, { href: fixture.url });
  const status = adapter.getStatus();
  assert.equal(status.capabilities.platformDetected, true);
  assert.equal(status.capabilities.editorDetectionAvailable, true);
  assert.equal(status.problem?.problemSlug, "two-sum");
});

test("sets up and cleans up scoped observers without retaining raw result text", () => {
  const fixture = leetCodeFixtures.normalProblem;
  const document = new FixtureDocument(fixture.selectors as Record<string, string>);
  let disconnected = 0;
  let callback: MutationCallback | undefined;
  const observer = {
    observe: () => undefined,
    disconnect: () => { disconnected += 1; },
    takeRecords: () => []
  } as unknown as MutationObserver;
  const adapter = new LeetCodeAdapter(document as unknown as Document, { href: fixture.url }, {
    clock: { now: () => "2026-08-15T09:00:00.000Z", createId: () => "event-1", setTimeout: () => 1, clearTimeout: () => undefined },
    createMutationObserver: (next) => { callback = next; return observer; }
  });
  const observations: unknown[] = [];
  adapter.start((observation) => observations.push(observation));
  assert.equal(document.listeners.has("click"), true);
  adapter.stop();
  assert.equal(document.listeners.has("click"), false);
  assert.equal(disconnected, 1);
  assert.equal(callback === undefined, false);
  assert.equal(JSON.stringify(observations).includes("Runtime Error"), false);
});

test("reports unavailable editor capability when the editor is temporarily absent", () => {
  const document = new FixtureDocument({ "#app": "" });
  const adapter = new LeetCodeAdapter(document as unknown as Document, { href: leetCodeFixtures.normalProblem.url });
  assert.equal(adapter.getStatus().capabilities.editorDetectionAvailable, false);
});
