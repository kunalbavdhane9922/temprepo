import type {
  EventPayloadByType,
  ProblemContext,
  RunOutcome,
  SubmissionOutcome
} from "@adaptive-mentor/contracts";

export const ADAPTER_VERSION = "leetcode-dom-v1";

export type NormalizedObservation =
  | { observationId: string; occurredAt: string; eventType: "code_change_summary"; payload: EventPayloadByType["code_change_summary"] }
  | { observationId: string; occurredAt: string; eventType: "run_attempt" }
  | { observationId: string; occurredAt: string; eventType: "run_result"; payload: { outcome: RunOutcome } }
  | { observationId: string; occurredAt: string; eventType: "submission_attempt" }
  | { observationId: string; occurredAt: string; eventType: "submission_result"; payload: { outcome: SubmissionOutcome } }
  | { observationId: string; occurredAt: string; eventType: "idle_period"; payload: EventPayloadByType["idle_period"] }
  | { observationId: string; occurredAt: string; eventType: "manual_hint_requested"; payload: EventPayloadByType["manual_hint_requested"] }
  | { observationId: string; occurredAt: string; eventType: "hint_rendered"; payload: EventPayloadByType["hint_rendered"] }
  | { observationId: string; occurredAt: string; eventType: "hint_render_acknowledged"; payload: EventPayloadByType["hint_render_acknowledged"] };

export interface AdapterCapabilities {
  platformDetected: boolean;
  problemExtractionAvailable: boolean;
  editorDetectionAvailable: boolean;
  resultDetectionAvailable: boolean;
  actionDetectionAvailable: boolean;
}

export interface AdapterStatus {
  adapterVersion: string;
  capabilities: AdapterCapabilities;
  problem?: ProblemContext;
  warning?: string;
}

export interface PlatformAdapter {
  getProblem(): ProblemContext | undefined;
  getStatus(): AdapterStatus;
  start(emit: (observation: NormalizedObservation) => void): void;
  stop(): void;
}

export interface AdapterClock {
  now(): string;
  createId(): string;
  setTimeout(callback: () => void, milliseconds: number): number;
  clearTimeout(handle: number): void;
}

export const browserClock: AdapterClock = {
  now: () => new Date().toISOString(),
  createId: () => crypto.randomUUID(),
  setTimeout: (callback, milliseconds) => window.setTimeout(callback, milliseconds),
  clearTimeout: (handle) => window.clearTimeout(handle)
};
