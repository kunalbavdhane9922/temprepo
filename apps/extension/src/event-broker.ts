import {
  EVENT_SCHEMA_VERSION,
  parseIsoTimestamp,
  parseProblemContext,
  type GeneratedHint,
  type MentorDecisionResponse,
  type MentorEventDraft,
  type ProblemContext
} from "@adaptive-mentor/contracts";
import type {
  ClearLocalDataResponse,
  CloseSessionResponse,
  ExtensionMessage,
  ExtensionMessageResponse,
  ExtensionResponse,
  StartSessionResponse,
  TrackingSettings,
  TrackingSettingsResponse
} from "./messages.js";
import type { NormalizedObservation } from "./platform/types.js";

export interface ExtensionTransport {
  send(message: ExtensionMessage): Promise<ExtensionMessageResponse>;
}

export interface BrokerClock {
  now(): string;
  createId(): string;
}

const browserBrokerClock: BrokerClock = {
  now: () => new Date().toISOString(),
  createId: () => crypto.randomUUID()
};

export type BrokerResult =
  | { ok: true; result?: MentorDecisionResponse; duplicate?: boolean }
  | { ok: false; error: string; errorCode: string };

function asBrokerResult(response: ExtensionMessageResponse): BrokerResult {
  if (!response.ok) return response;
  if ("result" in response) return { ok: true, result: response.result, duplicate: response.duplicate };
  return { ok: true };
}

function observationDraft(observation: NormalizedObservation): MentorEventDraft {
  parseIsoTimestamp(observation.occurredAt, "observation.occurredAt");
  const base = {
    schemaVersion: EVENT_SCHEMA_VERSION,
    eventId: observation.observationId,
    eventType: observation.eventType,
    occurredAt: observation.occurredAt
  };
  return "payload" in observation ? { ...base, payload: observation.payload } as MentorEventDraft : base as MentorEventDraft;
}

/**
 * The broker is the content-side boundary: it accepts normalized observations,
 * preserves their IDs across retries, binds them to the current attempt, and
 * never exposes adapter DOM details to the service worker or policy core.
 */
export class ExtensionEventBroker {
  #sessionId: string | undefined;
  #paused = false;
  #responses = new Map<string, BrokerResult>();
  #inFlight = new Map<string, Promise<BrokerResult>>();

  constructor(readonly transport: ExtensionTransport, readonly clock: BrokerClock = browserBrokerClock) {}

  get sessionId(): string | undefined { return this.#sessionId; }
  get paused(): boolean { return this.#paused; }

  async initialize(): Promise<TrackingSettingsResponse> {
    const response = await this.transport.send({ kind: "get_tracking_settings" }) as TrackingSettingsResponse;
    if (response.ok) this.#paused = response.settings.paused;
    return response;
  }

  async start(problem: ProblemContext): Promise<StartSessionResponse> {
    const validatedProblem = parseProblemContext(problem);
    const response = await this.transport.send({ kind: "start_session", problem: validatedProblem, occurredAt: this.clock.now() }) as StartSessionResponse;
    if (response.ok) this.#sessionId = response.sessionId;
    return response;
  }

  async close(closeReason: "abandoned" | "user_closed" = "abandoned"): Promise<CloseSessionResponse | undefined> {
    const sessionId = this.#sessionId;
    if (sessionId === undefined) return undefined;
    const response = await this.transport.send({ kind: "close_session", sessionId, closeReason, occurredAt: this.clock.now() }) as CloseSessionResponse;
    if (response.ok || (!response.ok && response.errorCode === "stale_session")) this.#sessionId = undefined;
    return response;
  }

  async publish(observation: NormalizedObservation): Promise<BrokerResult> {
    if (this.#paused) return { ok: false, errorCode: "tracking_paused", error: "Tracking is paused locally." };
    if (this.#sessionId === undefined) return { ok: false, errorCode: "missing_session", error: "No active mentoring session exists." };
    try {
      const event = observationDraft(observation);
      const cached = this.#responses.get(event.eventId);
      if (cached !== undefined) return cached;
      const pending = this.#inFlight.get(event.eventId);
      if (pending !== undefined) return pending;
      const delivery = this.deliver(event);
      this.#inFlight.set(event.eventId, delivery);
      try {
        const result = await delivery;
        if (result.ok) this.cache(event.eventId, result);
        return result;
      } finally {
        this.#inFlight.delete(event.eventId);
      }
    } catch (error) {
      return { ok: false, errorCode: "invalid_event", error: error instanceof Error ? error.message : "Invalid normalized observation." };
    }
  }

  async requestManualHint(): Promise<BrokerResult> {
    return this.publish({
      observationId: this.clock.createId(),
      occurredAt: this.clock.now(),
      eventType: "manual_hint_requested",
      payload: { userInitiated: true }
    });
  }

  async recordHintRendered(hint: GeneratedHint): Promise<BrokerResult> {
    if (hint.content.level === 0) return { ok: false, errorCode: "invalid_event", error: "A level-zero hint cannot be rendered as an intervention." };
    return this.publish({
      observationId: this.clock.createId(),
      occurredAt: this.clock.now(),
      eventType: "hint_rendered",
      payload: { decisionId: hint.decisionId, hintId: hint.hintId, level: hint.content.level }
    });
  }

  async acknowledgeHint(hint: GeneratedHint): Promise<BrokerResult> {
    return this.publish({
      observationId: this.clock.createId(),
      occurredAt: this.clock.now(),
      eventType: "hint_render_acknowledged",
      payload: { decisionId: hint.decisionId, hintId: hint.hintId }
    });
  }

  async setPaused(paused: boolean): Promise<TrackingSettingsResponse> {
    const response = await this.transport.send({ kind: "set_tracking_paused", paused }) as TrackingSettingsResponse;
    if (response.ok) this.#paused = response.settings.paused;
    return response;
  }

  async clearLocalData(): Promise<ClearLocalDataResponse> {
    const response = await this.transport.send({ kind: "clear_local_data" }) as ClearLocalDataResponse;
    if (response.ok) {
      this.#sessionId = undefined;
      this.#responses.clear();
      this.#inFlight.clear();
    }
    return response;
  }

  private async deliver(event: MentorEventDraft): Promise<BrokerResult> {
    const sessionId = this.#sessionId;
    if (sessionId === undefined) return { ok: false, errorCode: "missing_session", error: "No active mentoring session exists." };
    const response = await this.transport.send({ kind: "record_event", sessionId, event }) as ExtensionResponse;
    if (!response.ok && response.errorCode === "stale_session") this.#sessionId = undefined;
    return asBrokerResult(response);
  }

  private cache(eventId: string, response: BrokerResult): void {
    this.#responses.set(eventId, response);
    if (this.#responses.size > 256) this.#responses.delete(this.#responses.keys().next().value!);
  }
}
