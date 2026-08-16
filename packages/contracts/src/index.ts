/**
 * Shared domain contracts. Event payloads are deliberately behavioural-only and
 * runtime parsed before they can enter the mentoring core.
 */

export const EVENT_SCHEMA_VERSION = 2 as const;
export const SESSION_SCHEMA_VERSION = 2 as const;
export const MAX_EVENTS_PER_TIMELINE = 5_000;

export type Platform = "leetcode";
export type EventProducer = "extension" | "backend";
export type HintLevel = 0 | 1 | 2 | 3 | 4 | 5;
export type NonZeroHintLevel = Exclude<HintLevel, 0>;
export type SessionStatus = "active" | "solved" | "closed";
export type SessionCloseReason = "solved" | "abandoned" | "user_closed";

export type MentorEventType =
  | "session_started"
  | "code_change_summary"
  | "run_attempt"
  | "run_result"
  | "submission_attempt"
  | "submission_result"
  | "idle_period"
  | "manual_hint_requested"
  | "hint_rendered"
  | "hint_render_acknowledged";

export type RunOutcome = "passed" | "failed" | "compile_error" | "runtime_error" | "unknown";
export type SubmissionOutcome = "accepted" | "wrong_answer" | "time_limit" | "runtime_error" | "compile_error" | "unknown";

export interface ProblemContext {
  platform: Platform;
  problemSlug: string;
  title?: string;
  difficulty?: "easy" | "medium" | "hard" | "unknown";
  topics?: string[];
}

export interface EventPayloadByType {
  session_started: undefined;
  code_change_summary: { meaningful: boolean; burst: boolean };
  run_attempt: undefined;
  run_result: { outcome: RunOutcome };
  submission_attempt: undefined;
  submission_result: { outcome: SubmissionOutcome };
  idle_period: { durationSeconds: number };
  manual_hint_requested: { userInitiated: true };
  hint_rendered: { decisionId: string; hintId: string; level: NonZeroHintLevel };
  hint_render_acknowledged: { decisionId: string; hintId: string };
}

type EventWithoutPayload<Type extends MentorEventType> = {
  schemaVersion: typeof EVENT_SCHEMA_VERSION;
  eventId: string;
  sessionId: string;
  eventType: Type;
  occurredAt: string;
  producer: EventProducer;
  producerVersion: string;
  platform: Platform;
  payload?: never;
};

type EventWithPayload<Type extends MentorEventType> = {
  schemaVersion: typeof EVENT_SCHEMA_VERSION;
  eventId: string;
  sessionId: string;
  eventType: Type;
  occurredAt: string;
  producer: EventProducer;
  producerVersion: string;
  platform: Platform;
  payload: EventPayloadByType[Type];
};

export type MentorEvent =
  | EventWithoutPayload<"session_started">
  | EventWithPayload<"code_change_summary">
  | EventWithoutPayload<"run_attempt">
  | EventWithPayload<"run_result">
  | EventWithoutPayload<"submission_attempt">
  | EventWithPayload<"submission_result">
  | EventWithPayload<"idle_period">
  | EventWithPayload<"manual_hint_requested">
  | EventWithPayload<"hint_rendered">
  | EventWithPayload<"hint_render_acknowledged">;

/** An extension creates this before the service worker binds it to an attempt. */
export type MentorEventDraft = Omit<MentorEvent, "sessionId" | "producer" | "producerVersion" | "platform">;
export type MentorEventPayload = Exclude<MentorEvent["payload"], undefined>;

export interface MentoringSession {
  schemaVersion: typeof SESSION_SCHEMA_VERSION;
  sessionId: string;
  problem: ProblemContext;
  startedAt: string;
  status: SessionStatus;
  endedAt?: string;
  closeReason?: SessionCloseReason;
}

export interface ObservedLearnerSignals {
  elapsedMs: number;
  timeSinceProgressMs: number;
  meaningfulCodeRevisionBursts: number;
  runAttempts: number;
  runFailures: number;
  submissionAttempts: number;
  submissionFailures: number;
  idlePeriods: number;
  hasSolved: boolean;
  recentlyIntervened: boolean;
}

export interface LearnerInterpretations {
  possibleStruggle: boolean;
  interventionEligible: boolean;
}

/** Observed signals are facts; interpretations are intentionally limited policy outputs. */
export interface LearnerState {
  observed: ObservedLearnerSignals;
  interpretations: LearnerInterpretations;
}

export type DecisionReasonCode =
  | "session_solved"
  | "session_closed"
  | "cooldown_active"
  | "repeated_run_failures"
  | "repeated_submission_failures"
  | "inactivity_threshold"
  | "sustained_no_progress"
  | "manual_hint_request"
  | "normal_exploration"
  | "non_intervention_event";

export interface PolicyDecision {
  decisionId: string;
  sessionId: string;
  triggeredByEventId: string;
  policyVersion: string;
  shouldIntervene: boolean;
  approvedMaximumHintLevel: HintLevel;
  reasonCode: DecisionReasonCode;
  reason: string;
  learnerState: LearnerState;
}

export interface StructuredHint {
  level: HintLevel;
  title: string;
  guidance: string[];
  reflectionQuestion: string;
}

/** A generated local fallback or future provider result, distinct from its policy decision. */
export interface GeneratedHint {
  hintId: string;
  decisionId: string;
  content: StructuredHint;
}

export interface MentorDecisionRequest {
  session: MentoringSession;
  events: MentorEvent[];
  currentEvent: MentorEvent;
}

export interface MentorDecisionResponse {
  decision: PolicyDecision;
  fallbackHint?: GeneratedHint;
}

export class ContractValidationError extends Error {
  constructor(readonly path: string, message: string) {
    super(`${path}: ${message}`);
    this.name = "ContractValidationError";
  }
}

const ISO_UTC_MILLISECONDS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const EVENT_TYPES = new Set<MentorEventType>([
  "session_started", "code_change_summary", "run_attempt", "run_result", "submission_attempt",
  "submission_result", "idle_period", "manual_hint_requested", "hint_rendered", "hint_render_acknowledged"
]);
const RUN_OUTCOMES = new Set<RunOutcome>(["passed", "failed", "compile_error", "runtime_error", "unknown"]);
const SUBMISSION_OUTCOMES = new Set<SubmissionOutcome>(["accepted", "wrong_answer", "time_limit", "runtime_error", "compile_error", "unknown"]);
const DIFFICULTIES = new Set<NonNullable<ProblemContext["difficulty"]>>(["easy", "medium", "hard", "unknown"]);
const CLOSE_REASONS = new Set<SessionCloseReason>(["solved", "abandoned", "user_closed"]);

function fail(path: string, message: string): never {
  throw new ContractValidationError(path, message);
}

function asRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) fail(path, "must be an object.");
  return value as Record<string, unknown>;
}

function assertOnlyKeys(record: Record<string, unknown>, allowed: readonly string[], path: string): void {
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) fail(`${path}.${key}`, "is not allowed.");
  }
}

function stringValue(value: unknown, path: string, maximumLength: number): string {
  if (typeof value !== "string") fail(path, "must be a string.");
  const trimmed = value.trim();
  if (trimmed.length === 0) fail(path, "must not be empty.");
  if (trimmed.length > maximumLength) fail(path, `must be at most ${maximumLength} characters.`);
  return trimmed;
}

function booleanValue(value: unknown, path: string): boolean {
  if (typeof value !== "boolean") fail(path, "must be a boolean.");
  return value;
}

function numberValue(value: unknown, path: string, minimum: number, maximum: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) fail(path, "must be a finite number.");
  if (value < minimum || value > maximum) fail(path, `must be between ${minimum} and ${maximum}.`);
  return value;
}

function identifierValue(value: unknown, path: string): string {
  return stringValue(value, path, 128);
}

export function isHintLevel(value: unknown): value is HintLevel {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 5;
}

export function parseIsoTimestamp(value: unknown, path = "timestamp"): string {
  const timestamp = stringValue(value, path, 30);
  if (!ISO_UTC_MILLISECONDS.test(timestamp)) fail(path, "must be a canonical UTC ISO-8601 timestamp with milliseconds.");
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString() !== timestamp) fail(path, "is not a real UTC timestamp.");
  return timestamp;
}

export function parseProblemContext(input: unknown): ProblemContext {
  const record = asRecord(input, "problem");
  assertOnlyKeys(record, ["platform", "problemSlug", "title", "difficulty", "topics"], "problem");
  if (record.platform !== "leetcode") fail("problem.platform", "must be the supported platform 'leetcode'.");
  const problemSlug = stringValue(record.problemSlug, "problem.problemSlug", 200);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(problemSlug)) fail("problem.problemSlug", "must be a lowercase URL slug.");

  const result: ProblemContext = { platform: "leetcode", problemSlug };
  if (record.title !== undefined) result.title = stringValue(record.title, "problem.title", 256);
  if (record.difficulty !== undefined) {
    if (typeof record.difficulty !== "string" || !DIFFICULTIES.has(record.difficulty as NonNullable<ProblemContext["difficulty"]>)) {
      fail("problem.difficulty", "must be easy, medium, hard, or unknown.");
    }
    result.difficulty = record.difficulty as NonNullable<ProblemContext["difficulty"]>;
  }
  if (record.topics !== undefined) {
    if (!Array.isArray(record.topics) || record.topics.length > 20) fail("problem.topics", "must be an array with at most 20 values.");
    result.topics = record.topics.map((topic, index) => stringValue(topic, `problem.topics[${index}]`, 64));
  }
  return result;
}

function parseEventPayload(eventType: MentorEventType, value: unknown): MentorEventPayload | undefined {
  if (eventType === "session_started" || eventType === "run_attempt" || eventType === "submission_attempt") {
    if (value !== undefined) fail("event.payload", "is not allowed for this event type.");
    return undefined;
  }

  const payload = asRecord(value, "event.payload");
  switch (eventType) {
    case "code_change_summary":
      assertOnlyKeys(payload, ["meaningful", "burst"], "event.payload");
      return {
        meaningful: booleanValue(payload.meaningful, "event.payload.meaningful"),
        burst: booleanValue(payload.burst, "event.payload.burst")
      };
    case "run_result":
      assertOnlyKeys(payload, ["outcome"], "event.payload");
      if (typeof payload.outcome !== "string" || !RUN_OUTCOMES.has(payload.outcome as RunOutcome)) fail("event.payload.outcome", "is not a supported run outcome.");
      return { outcome: payload.outcome as RunOutcome };
    case "submission_result":
      assertOnlyKeys(payload, ["outcome"], "event.payload");
      if (typeof payload.outcome !== "string" || !SUBMISSION_OUTCOMES.has(payload.outcome as SubmissionOutcome)) fail("event.payload.outcome", "is not a supported submission outcome.");
      return { outcome: payload.outcome as SubmissionOutcome };
    case "idle_period":
      assertOnlyKeys(payload, ["durationSeconds"], "event.payload");
      return { durationSeconds: numberValue(payload.durationSeconds, "event.payload.durationSeconds", 1, 86_400) };
    case "manual_hint_requested":
      assertOnlyKeys(payload, ["userInitiated"], "event.payload");
      if (payload.userInitiated !== true) fail("event.payload.userInitiated", "must be true.");
      return { userInitiated: true };
    case "hint_rendered":
      assertOnlyKeys(payload, ["decisionId", "hintId", "level"], "event.payload");
      if (!isHintLevel(payload.level) || payload.level === 0) fail("event.payload.level", "must be a hint level from 1 through 5.");
      return {
        decisionId: identifierValue(payload.decisionId, "event.payload.decisionId"),
        hintId: identifierValue(payload.hintId, "event.payload.hintId"),
        level: payload.level
      };
    case "hint_render_acknowledged":
      assertOnlyKeys(payload, ["decisionId", "hintId"], "event.payload");
      return {
        decisionId: identifierValue(payload.decisionId, "event.payload.decisionId"),
        hintId: identifierValue(payload.hintId, "event.payload.hintId")
      };
  }
}

export function parseMentorEvent(input: unknown): MentorEvent {
  const record = asRecord(input, "event");
  assertOnlyKeys(record, ["schemaVersion", "eventId", "sessionId", "eventType", "occurredAt", "producer", "producerVersion", "platform", "payload"], "event");
  if (record.schemaVersion !== EVENT_SCHEMA_VERSION) fail("event.schemaVersion", "must be version 2.");
  if (typeof record.eventType !== "string" || !EVENT_TYPES.has(record.eventType as MentorEventType)) fail("event.eventType", "is not supported.");
  if (record.producer !== "extension" && record.producer !== "backend") fail("event.producer", "must be extension or backend.");
  if (record.platform !== "leetcode") fail("event.platform", "must be the supported platform 'leetcode'.");
  const eventType = record.eventType as MentorEventType;
  const payload = parseEventPayload(eventType, record.payload);
  const base = {
    schemaVersion: EVENT_SCHEMA_VERSION,
    eventId: identifierValue(record.eventId, "event.eventId"),
    sessionId: identifierValue(record.sessionId, "event.sessionId"),
    eventType,
    occurredAt: parseIsoTimestamp(record.occurredAt, "event.occurredAt"),
    producer: record.producer as EventProducer,
    producerVersion: stringValue(record.producerVersion, "event.producerVersion", 64),
    platform: "leetcode" as const
  };
  return payload === undefined ? base as MentorEvent : { ...base, payload } as MentorEvent;
}

export function parseMentoringSession(input: unknown): MentoringSession {
  const record = asRecord(input, "session");
  assertOnlyKeys(record, ["schemaVersion", "sessionId", "problem", "startedAt", "status", "endedAt", "closeReason"], "session");
  if (record.schemaVersion !== SESSION_SCHEMA_VERSION) fail("session.schemaVersion", "must be version 2.");
  if (record.status !== "active" && record.status !== "solved" && record.status !== "closed") fail("session.status", "must be active, solved, or closed.");
  const status = record.status as SessionStatus;
  const startedAt = parseIsoTimestamp(record.startedAt, "session.startedAt");
  const result: MentoringSession = {
    schemaVersion: SESSION_SCHEMA_VERSION,
    sessionId: identifierValue(record.sessionId, "session.sessionId"),
    problem: parseProblemContext(record.problem),
    startedAt,
    status
  };

  if (status === "active") {
    if (record.endedAt !== undefined || record.closeReason !== undefined) fail("session", "an active session must not have an end timestamp or close reason.");
    return result;
  }

  const endedAt = parseIsoTimestamp(record.endedAt, "session.endedAt");
  if (Date.parse(endedAt) < Date.parse(startedAt)) fail("session.endedAt", "must not precede session.startedAt.");
  if (typeof record.closeReason !== "string" || !CLOSE_REASONS.has(record.closeReason as SessionCloseReason)) fail("session.closeReason", "is not supported.");
  const closeReason = record.closeReason as SessionCloseReason;
  if (status === "solved" && closeReason !== "solved") fail("session.closeReason", "must be solved when session.status is solved.");
  if (status === "closed" && closeReason === "solved") fail("session.closeReason", "must be abandoned or user_closed when session.status is closed.");
  result.endedAt = endedAt;
  result.closeReason = closeReason;
  return result;
}

function parseEventCollection(input: unknown, session: MentoringSession, path: string): MentorEvent[] {
  if (!Array.isArray(input)) fail(path, "must be an array.");
  if (input.length > MAX_EVENTS_PER_TIMELINE) fail(path, `must contain at most ${MAX_EVENTS_PER_TIMELINE} events.`);
  const ids = new Set<string>();
  return input.map((value, index) => {
    const event = parseMentorEvent(value);
    if (event.sessionId !== session.sessionId) fail(`${path}[${index}].sessionId`, "must match the session.");
    if (event.platform !== session.problem.platform) fail(`${path}[${index}].platform`, "must match the session problem platform.");
    if (Date.parse(event.occurredAt) < Date.parse(session.startedAt)) fail(`${path}[${index}].occurredAt`, "must not precede session.startedAt.");
    if (ids.has(event.eventId)) fail(`${path}[${index}].eventId`, "must be unique within a timeline.");
    ids.add(event.eventId);
    return event;
  });
}

export function parseMentorDecisionRequest(input: unknown): MentorDecisionRequest {
  const record = asRecord(input, "request");
  assertOnlyKeys(record, ["session", "events", "currentEvent"], "request");
  const session = parseMentoringSession(record.session);
  const events = parseEventCollection(record.events, session, "request.events");
  const currentEvent = parseMentorEvent(record.currentEvent);
  if (currentEvent.sessionId !== session.sessionId || currentEvent.platform !== session.problem.platform) {
    fail("request.currentEvent", "must belong to the supplied session and platform.");
  }
  if (!events.some((event) => event.eventId === currentEvent.eventId)) {
    fail("request.currentEvent.eventId", "must exist in request.events.");
  }
  return { session, events, currentEvent };
}

export function parseStructuredHint(input: unknown): StructuredHint {
  const record = asRecord(input, "hint");
  assertOnlyKeys(record, ["level", "title", "guidance", "reflectionQuestion"], "hint");
  if (!isHintLevel(record.level)) fail("hint.level", "must be a hint level from 0 through 5.");
  const title = stringValue(record.title, "hint.title", 100);
  if (!Array.isArray(record.guidance) || record.guidance.length < 1 || record.guidance.length > 4) fail("hint.guidance", "must contain one to four items.");
  const guidance = record.guidance.map((item, index) => stringValue(item, `hint.guidance[${index}]`, 280));
  const reflectionQuestion = stringValue(record.reflectionQuestion, "hint.reflectionQuestion", 280);
  return { level: record.level, title, guidance, reflectionQuestion };
}
