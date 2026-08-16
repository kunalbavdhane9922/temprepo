import type {
  GeneratedHint,
  MentorDecisionResponse,
  MentorEventDraft,
  ProblemContext
} from "@adaptive-mentor/contracts";

export type ExtensionErrorCode =
  | "malformed_message"
  | "unsupported_message"
  | "invalid_event"
  | "missing_session"
  | "stale_session"
  | "tracking_paused"
  | "storage_failure"
  | "internal_error";

export interface ExtensionFailureResponse {
  ok: false;
  errorCode: ExtensionErrorCode;
  error: string;
}

export interface TrackingSettings {
  paused: boolean;
}

export interface ExtensionHealth {
  extensionVersion: string;
  adapterVersion: string;
  eventSchemaVersion: number;
  storageAvailable: boolean;
}

/** The content script requests an attempt; it never assigns session identity itself. */
export type ExtensionMessage =
  | { kind: "start_session"; problem: ProblemContext; occurredAt: string }
  | { kind: "record_event"; sessionId: string; event: MentorEventDraft }
  | { kind: "close_session"; sessionId: string; occurredAt: string; closeReason: "abandoned" | "user_closed" }
  | { kind: "get_tracking_settings" }
  | { kind: "set_tracking_paused"; paused: boolean }
  | { kind: "clear_local_data" }
  | { kind: "get_extension_health" };

export type StartSessionResponse =
  | { ok: true; sessionId: string }
  | ExtensionFailureResponse;

export type ExtensionResponse =
  | { ok: true; result: MentorDecisionResponse; duplicate: boolean }
  | ExtensionFailureResponse;

export type CloseSessionResponse =
  | { ok: true; closed: true }
  | ExtensionFailureResponse;

export type TrackingSettingsResponse =
  | { ok: true; settings: TrackingSettings }
  | ExtensionFailureResponse;

export type ClearLocalDataResponse =
  | { ok: true; cleared: true }
  | ExtensionFailureResponse;

export type ExtensionHealthResponse =
  | { ok: true; health: ExtensionHealth }
  | ExtensionFailureResponse;

export type ExtensionMessageResponse =
  | StartSessionResponse
  | ExtensionResponse
  | CloseSessionResponse
  | TrackingSettingsResponse
  | ClearLocalDataResponse
  | ExtensionHealthResponse;

export function failure(errorCode: ExtensionErrorCode, error: string): ExtensionFailureResponse {
  return { ok: false, errorCode, error };
}

export function isExtensionMessage(input: unknown): input is ExtensionMessage {
  if (typeof input !== "object" || input === null || Array.isArray(input) || !("kind" in input)) return false;
  const kind = (input as { kind?: unknown }).kind;
  return kind === "start_session" || kind === "record_event" || kind === "close_session" ||
    kind === "get_tracking_settings" || kind === "set_tracking_paused" || kind === "clear_local_data" ||
    kind === "get_extension_health";
}
