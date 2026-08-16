import {
  closeLocalMentoringSession,
  createLocalMentoringTimeline,
  applyMentorEvent,
  parsePrivacySafeEvent
} from "@adaptive-mentor/core";
import {
  EVENT_SCHEMA_VERSION,
  parseIsoTimestamp,
  parseProblemContext,
  type MentorEvent,
  type MentoringSession,
  type ProblemContext
} from "@adaptive-mentor/contracts";
import {
  failure,
  isExtensionMessage,
  type ExtensionHealth,
  type ExtensionMessage,
  type ExtensionMessageResponse
} from "./messages.js";
import { ADAPTER_VERSION } from "./platform/types.js";
import { ExtensionStorageError, type LocalTimelineStore } from "./storage/outbox.js";
import type { TrackingSettingsStore } from "./storage/settings.js";

export interface ExtensionCoordinatorMetadata {
  extensionVersion: string;
  adapterVersion: string;
}

function toEvent(
  draft: Record<string, unknown>,
  session: MentoringSession,
  extensionVersion: string
): MentorEvent {
  return parsePrivacySafeEvent({
    ...draft,
    sessionId: session.sessionId,
    producer: "extension",
    producerVersion: extensionVersion,
    platform: session.problem.platform
  });
}

function storageFailure(error: unknown): ReturnType<typeof failure> {
  if (error instanceof ExtensionStorageError) return failure("storage_failure", error.message);
  return failure("internal_error", error instanceof Error ? error.message : "Unexpected extension failure.");
}

/** Message boundary that remains valid after an MV3 worker restart because all timelines live in IndexedDB. */
export class ExtensionMessageCoordinator {
  constructor(
    readonly timelines: LocalTimelineStore,
    readonly settings: TrackingSettingsStore,
    readonly metadata: ExtensionCoordinatorMetadata
  ) {}

  async handle(input: unknown): Promise<ExtensionMessageResponse> {
    if (!isExtensionMessage(input)) return failure("unsupported_message", "Unsupported extension message.");
    try {
      switch (input.kind) {
        case "start_session": return await this.startSession(input);
        case "record_event": return await this.recordEvent(input);
        case "close_session": return await this.closeSession(input);
        case "get_tracking_settings": return { ok: true, settings: await this.settings.get() };
        case "set_tracking_paused":
          if (typeof input.paused !== "boolean") return failure("malformed_message", "Tracking pause state must be a boolean.");
          return { ok: true, settings: await this.settings.set(input.paused) };
        case "clear_local_data":
          await this.timelines.clear();
          await this.settings.clear();
          return { ok: true, cleared: true };
        case "get_extension_health":
          return { ok: true, health: await this.health() };
      }
    } catch (error) {
      return storageFailure(error);
    }
  }

  private async startSession(message: Extract<ExtensionMessage, { kind: "start_session" }>): Promise<ExtensionMessageResponse> {
    if ((await this.settings.get()).paused) return failure("tracking_paused", "Tracking is paused locally.");
    let problem: ProblemContext;
    let occurredAt: string;
    try {
      problem = parseProblemContext(message.problem);
      occurredAt = parseIsoTimestamp(message.occurredAt, "message.occurredAt");
    } catch (error) {
      return failure("malformed_message", error instanceof Error ? error.message : "Invalid session start message.");
    }
    const sessionId = crypto.randomUUID();
    const timeline = createLocalMentoringTimeline(problem, sessionId, occurredAt);
    const event = toEvent({
      schemaVersion: EVENT_SCHEMA_VERSION,
      eventId: crypto.randomUUID(),
      eventType: "session_started",
      occurredAt
    }, timeline.session, this.metadata.extensionVersion);
    const result = applyMentorEvent(timeline, event);
    await this.timelines.saveTimeline(result.timeline);
    return { ok: true, sessionId };
  }

  private async recordEvent(message: Extract<ExtensionMessage, { kind: "record_event" }>): Promise<ExtensionMessageResponse> {
    if ((await this.settings.get()).paused) return failure("tracking_paused", "Tracking is paused locally.");
    if (typeof message.sessionId !== "string" || message.sessionId.trim().length === 0) return failure("malformed_message", "A session ID is required.");
    const timeline = await this.timelines.loadTimeline(message.sessionId);
    if (timeline === undefined) return failure("stale_session", "The mentoring session is no longer available.");
    let event: MentorEvent;
    try {
      event = toEvent(message.event as unknown as Record<string, unknown>, timeline.session, this.metadata.extensionVersion);
    } catch (error) {
      return failure("invalid_event", error instanceof Error ? error.message : "Invalid behavioural event.");
    }
    try {
      const result = applyMentorEvent(timeline, event);
      if (!result.duplicate) await this.timelines.saveTimeline(result.timeline);
      return {
        ok: true,
        duplicate: result.duplicate,
        result: {
          decision: result.decision,
          ...(result.fallbackHint === undefined ? {} : { fallbackHint: result.fallbackHint })
        }
      };
    } catch (error) {
      if (error instanceof ExtensionStorageError) throw error;
      const detail = error instanceof Error ? error.message : "Could not process behavioural event.";
      if (/solved or closed|Cannot append/.test(detail)) return failure("stale_session", detail);
      return failure("invalid_event", detail);
    }
  }

  private async closeSession(message: Extract<ExtensionMessage, { kind: "close_session" }>): Promise<ExtensionMessageResponse> {
    if (message.closeReason !== "abandoned" && message.closeReason !== "user_closed") return failure("malformed_message", "Unsupported session close reason.");
    if (typeof message.sessionId !== "string" || message.sessionId.trim().length === 0) return failure("malformed_message", "A session ID is required.");
    const timeline = await this.timelines.loadTimeline(message.sessionId);
    if (timeline === undefined) return failure("stale_session", "The mentoring session is no longer available.");
    if (timeline.session.status === "solved") return { ok: true, closed: true };
    try {
      const closedAt = parseIsoTimestamp(message.occurredAt, "message.occurredAt");
      await this.timelines.saveTimeline(closeLocalMentoringSession(timeline, closedAt, message.closeReason));
      return { ok: true, closed: true };
    } catch (error) {
      if (error instanceof ExtensionStorageError) throw error;
      return failure("malformed_message", error instanceof Error ? error.message : "Could not close mentoring session.");
    }
  }

  private async health(): Promise<ExtensionHealth> {
    return {
      extensionVersion: this.metadata.extensionVersion,
      adapterVersion: this.metadata.adapterVersion || ADAPTER_VERSION,
      eventSchemaVersion: EVENT_SCHEMA_VERSION,
      storageAvailable: await this.timelines.isAvailable()
    };
  }
}
