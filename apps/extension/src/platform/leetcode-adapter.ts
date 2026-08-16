import type { ProblemContext, RunOutcome, SubmissionOutcome } from "@adaptive-mentor/contracts";
import {
  ADAPTER_VERSION,
  browserClock,
  type AdapterClock,
  type AdapterStatus,
  type NormalizedObservation,
  type PlatformAdapter
} from "./types.js";

const EDITOR_SELECTORS = [
  "[data-cy='code-editor'] .monaco-editor",
  "[data-testid='code-editor'] .monaco-editor",
  "#editor .monaco-editor",
  "[data-cy='code-editor'] textarea"
];
const RESULT_SELECTORS = [
  "[data-cy='submission-result']",
  "[data-cy='run-result']",
  "[data-cy='result-container']",
  "[role='alert'][data-cy]"
];
const ACTION_SELECTORS = {
  run: ["[data-cy='run-code-btn']", "[data-testid='run-code-button']", "button[aria-label='Run Code']"],
  submit: ["[data-cy='submit-code-btn']", "[data-testid='submit-code-button']", "button[aria-label='Submit']"]
} as const;

type ActionKind = "run" | "submit";
type MutationObserverFactory = (callback: MutationCallback) => MutationObserver;

export interface LeetCodeAdapterDependencies {
  clock?: AdapterClock;
  createMutationObserver?: MutationObserverFactory;
}

function normalizeDifficulty(value: string | null | undefined): NonNullable<ProblemContext["difficulty"]> {
  switch (value?.trim().toLowerCase()) {
    case "easy": return "easy";
    case "medium": return "medium";
    case "hard": return "hard";
    default: return "unknown";
  }
}

function textFrom(document: Document, selectors: readonly string[]): string | undefined {
  for (const selector of selectors) {
    const value = document.querySelector(selector)?.textContent?.trim();
    if (value) return value.slice(0, 256);
  }
  return undefined;
}

/** Stable identity comes from the route; page text is optional display metadata only. */
export function problemFromLeetCodeUrl(url: string, document?: Document): ProblemContext | undefined {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  if (parsed.hostname !== "leetcode.com" && parsed.hostname !== "www.leetcode.com") return undefined;
  const match = parsed.pathname.match(/^\/problems\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/);
  if (!match) return undefined;
  const title = document === undefined ? undefined : textFrom(document, ["[data-cy='question-title']", "h1"]);
  const difficulty = document === undefined
    ? "unknown"
    : normalizeDifficulty(textFrom(document, ["[data-difficulty]", "[data-cy='question-difficulty']"]));
  return {
    platform: "leetcode",
    problemSlug: match[1]!,
    ...(title === undefined ? {} : { title }),
    difficulty
  };
}

export function normalizeLeetCodeAction(element: Element | null): ActionKind | undefined {
  if (element === null) return undefined;
  for (const selector of ACTION_SELECTORS.run) if (element.matches(selector) || element.closest(selector) !== null) return "run";
  for (const selector of ACTION_SELECTORS.submit) if (element.matches(selector) || element.closest(selector) !== null) return "submit";

  const accessibleName = (element.closest("button, [role='button']")?.getAttribute("aria-label") ?? "").trim().toLowerCase();
  if (accessibleName === "run code" || accessibleName === "run") return "run";
  if (accessibleName === "submit" || accessibleName === "submit solution") return "submit";

  // Last-resort, scoped fallback for a changing platform UI. This remains adapter-local.
  const fallbackLabel = (element.closest("button, [role='button']")?.textContent ?? "").trim().toLowerCase();
  if (fallbackLabel === "run" || fallbackLabel === "run code") return "run";
  if (fallbackLabel === "submit" || fallbackLabel === "submit solution") return "submit";
  return undefined;
}

export type NormalizedLeetCodeResult =
  | { eventType: "run_result"; payload: { outcome: RunOutcome } }
  | { eventType: "submission_result"; payload: { outcome: SubmissionOutcome } };

type ObservationWithoutIdentity =
  | { eventType: "code_change_summary"; payload: { meaningful: boolean; burst: boolean } }
  | { eventType: "run_attempt" }
  | { eventType: "run_result"; payload: { outcome: RunOutcome } }
  | { eventType: "submission_attempt" }
  | { eventType: "submission_result"; payload: { outcome: SubmissionOutcome } };

/** Raw text is used only within this function and is discarded after enum normalization. */
export function normalizeLeetCodeResult(rawText: string, lastAction: ActionKind | undefined): NormalizedLeetCodeResult | undefined {
  const value = rawText.trim().toLowerCase();
  if (value.length === 0) return undefined;
  if (/accepted/.test(value)) return { eventType: "submission_result", payload: { outcome: "accepted" } };
  if (/wrong answer/.test(value)) return { eventType: "submission_result", payload: { outcome: "wrong_answer" } };
  if (/time limit exceeded/.test(value)) return { eventType: "submission_result", payload: { outcome: "time_limit" } };
  if (/runtime error/.test(value)) {
    return lastAction === "submit"
      ? { eventType: "submission_result", payload: { outcome: "runtime_error" } }
      : { eventType: "run_result", payload: { outcome: "runtime_error" } };
  }
  if (/compile error/.test(value)) {
    return lastAction === "submit"
      ? { eventType: "submission_result", payload: { outcome: "compile_error" } }
      : { eventType: "run_result", payload: { outcome: "compile_error" } };
  }
  if (lastAction === "submit") return { eventType: "submission_result", payload: { outcome: "unknown" } };
  if (lastAction === "run") return { eventType: "run_result", payload: { outcome: "unknown" } };
  return undefined;
}

function candidateResultNode(node: Node): Element | undefined {
  if (!(node instanceof Element)) return undefined;
  for (const selector of RESULT_SELECTORS) {
    if (node.matches(selector)) return node;
    const nested = node.querySelector(selector);
    if (nested !== null) return nested;
  }
  return undefined;
}

export class LeetCodeAdapter implements PlatformAdapter {
  #emit: ((observation: NormalizedObservation) => void) | undefined;
  #clock: AdapterClock;
  #createMutationObserver: MutationObserverFactory;
  #resultObserver: MutationObserver | undefined;
  #editor: Element | undefined;
  #editorTimer: number | undefined;
  #reconcileTimer: number | undefined;
  #lastAction: ActionKind | undefined;
  #lastResultFingerprint: string | undefined;
  #started = false;

  constructor(
    readonly document: Document,
    readonly location: Pick<Location, "href">,
    dependencies: LeetCodeAdapterDependencies = {}
  ) {
    this.#clock = dependencies.clock ?? browserClock;
    this.#createMutationObserver = dependencies.createMutationObserver ?? ((callback) => new MutationObserver(callback));
  }

  getProblem(): ProblemContext | undefined {
    return problemFromLeetCodeUrl(this.location.href, this.document);
  }

  getStatus(): AdapterStatus {
    const problem = this.getProblem();
    const editorAvailable = this.findEditor() !== undefined;
    const resultAvailable = RESULT_SELECTORS.some((selector) => this.document.querySelector(selector) !== null) || this.document.querySelector("#app") !== null;
    return {
      adapterVersion: ADAPTER_VERSION,
      capabilities: {
        platformDetected: problem !== undefined,
        problemExtractionAvailable: problem !== undefined,
        editorDetectionAvailable: editorAvailable,
        resultDetectionAvailable: resultAvailable,
        actionDetectionAvailable: true
      },
      ...(problem === undefined ? { warning: "The current route is not a supported LeetCode problem page." } : { problem })
    };
  }

  start(emit: (observation: NormalizedObservation) => void): void {
    if (this.#started) this.stop();
    this.#started = true;
    this.#emit = emit;
    this.document.addEventListener("click", this.onClick, true);
    this.reconcileEditor();
    const observationRoot = this.document.querySelector("#app") ?? this.document.body;
    if (observationRoot !== null) {
      this.#resultObserver = this.#createMutationObserver(this.onMutations);
      this.#resultObserver.observe(observationRoot, { childList: true, subtree: true });
    }
  }

  stop(): void {
    this.#started = false;
    this.#emit = undefined;
    this.document.removeEventListener("click", this.onClick, true);
    this.detachEditor();
    this.#resultObserver?.disconnect();
    this.#resultObserver = undefined;
    if (this.#reconcileTimer !== undefined) this.#clock.clearTimeout(this.#reconcileTimer);
    this.#reconcileTimer = undefined;
    this.#lastAction = undefined;
    this.#lastResultFingerprint = undefined;
  }

  private emit(observation: ObservationWithoutIdentity): void {
    this.#emit?.({ ...observation, observationId: this.#clock.createId(), occurredAt: this.#clock.now() } as NormalizedObservation);
  }

  private findEditor(): Element | undefined {
    for (const selector of EDITOR_SELECTORS) {
      const editor = this.document.querySelector(selector);
      if (editor !== null) return editor;
    }
    return undefined;
  }

  private reconcileEditor(): void {
    const nextEditor = this.findEditor();
    if (nextEditor === this.#editor) return;
    this.detachEditor();
    if (nextEditor === undefined) return;
    this.#editor = nextEditor;
    nextEditor.addEventListener("input", this.onEditorInput);
  }

  private detachEditor(): void {
    if (this.#editor !== undefined) this.#editor.removeEventListener("input", this.onEditorInput);
    this.#editor = undefined;
    if (this.#editorTimer !== undefined) this.#clock.clearTimeout(this.#editorTimer);
    this.#editorTimer = undefined;
  }

  private scheduleEditorReconcile(): void {
    if (this.#reconcileTimer !== undefined) return;
    this.#reconcileTimer = this.#clock.setTimeout(() => {
      this.#reconcileTimer = undefined;
      this.reconcileEditor();
    }, 100);
  }

  private onClick = (event: Event): void => {
    const action = normalizeLeetCodeAction(event.target instanceof Element ? event.target : null);
    if (action === undefined) return;
    this.#lastAction = action;
    this.#lastResultFingerprint = undefined;
    this.emit(action === "run" ? { eventType: "run_attempt" } : { eventType: "submission_attempt" });
  };

  private onEditorInput = (): void => {
    if (this.#editorTimer !== undefined) this.#clock.clearTimeout(this.#editorTimer);
    this.#editorTimer = this.#clock.setTimeout(() => {
      this.#editorTimer = undefined;
      // A debounced revision burst is activity only; the core does not call it progress.
      this.emit({ eventType: "code_change_summary", payload: { meaningful: true, burst: true } });
    }, 1_500);
  };

  private onMutations: MutationCallback = (mutations): void => {
    this.scheduleEditorReconcile();
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        const candidate = candidateResultNode(node);
        if (candidate === undefined) continue;
        const normalized = normalizeLeetCodeResult(candidate.textContent ?? "", this.#lastAction);
        if (normalized === undefined) continue;
        const fingerprint = `${normalized.eventType}:${normalized.payload.outcome}`;
        if (fingerprint === this.#lastResultFingerprint) continue;
        this.#lastResultFingerprint = fingerprint;
        this.emit(normalized);
      }
    }
  };
}
