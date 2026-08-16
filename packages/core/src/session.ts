import {
  MAX_EVENTS_PER_TIMELINE,
  SESSION_SCHEMA_VERSION,
  parseIsoTimestamp,
  parseMentorEvent,
  parseMentoringSession,
  parseProblemContext,
  type GeneratedHint,
  type MentorEvent,
  type MentoringSession,
  type PolicyDecision,
  type ProblemContext,
  type SessionCloseReason
} from "@adaptive-mentor/contracts";
import {
  createFallbackHint,
  evaluateMentorPolicy,
  type PolicyConfiguration
} from "./policy.js";

/** Local extension persistence shape, not a database or synchronization model. */
export interface LocalMentoringTimeline {
  storageVersion: 1;
  session: MentoringSession;
  events: MentorEvent[];
  decisions: PolicyDecision[];
  hints: GeneratedHint[];
}

export interface ApplyEventResult {
  timeline: LocalMentoringTimeline;
  duplicate: boolean;
  decision: PolicyDecision;
  fallbackHint?: GeneratedHint;
}

function assertTimelineEvents(session: MentoringSession, events: MentorEvent[]): MentorEvent[] {
  if (events.length > MAX_EVENTS_PER_TIMELINE) throw new Error(`A local timeline can contain at most ${MAX_EVENTS_PER_TIMELINE} events.`);
  const ids = new Set<string>();
  return events.map((event) => {
    const parsed = parseMentorEvent(event);
    if (parsed.sessionId !== session.sessionId || parsed.platform !== session.problem.platform) {
      throw new Error("Every local event must belong to the local session and platform.");
    }
    if (Date.parse(parsed.occurredAt) < Date.parse(session.startedAt)) {
      throw new Error("A local event cannot precede the session start.");
    }
    if (ids.has(parsed.eventId)) throw new Error("A local timeline cannot contain duplicate event IDs.");
    ids.add(parsed.eventId);
    return parsed;
  });
}

function validateTimeline(timeline: LocalMentoringTimeline): LocalMentoringTimeline {
  const session = parseMentoringSession(timeline.session);
  const events = assertTimelineEvents(session, timeline.events);
  if (timeline.storageVersion !== 1 || !Array.isArray(timeline.decisions) || !Array.isArray(timeline.hints)) {
    throw new Error("Stored local mentor timeline is malformed.");
  }
  return { ...timeline, session, events, decisions: [...timeline.decisions], hints: [...timeline.hints] };
}

export function createLocalMentoringTimeline(
  problemInput: ProblemContext,
  sessionId: string,
  startedAt: string
): LocalMentoringTimeline {
  const session: MentoringSession = {
    schemaVersion: SESSION_SCHEMA_VERSION,
    sessionId,
    problem: parseProblemContext(problemInput),
    startedAt: parseIsoTimestamp(startedAt, "session.startedAt"),
    status: "active"
  };
  return { storageVersion: 1, session: parseMentoringSession(session), events: [], decisions: [], hints: [] };
}

function solvedSessionAfterEvent(session: MentoringSession, event: MentorEvent): MentoringSession {
  if (event.eventType !== "submission_result" || event.payload.outcome !== "accepted") return session;
  return {
    ...session,
    status: "solved",
    endedAt: event.occurredAt,
    closeReason: "solved"
  };
}

/**
 * Applies a validated envelope once. A repeated event returns its original
 * decision and hint without mutating the timeline or invoking policy again.
 */
export function applyMentorEvent(
  timelineInput: LocalMentoringTimeline,
  eventInput: MentorEvent,
  configuration: Partial<PolicyConfiguration> = {}
): ApplyEventResult {
  const timeline = validateTimeline(timelineInput);
  const event = parseMentorEvent(eventInput);
  if (event.sessionId !== timeline.session.sessionId || event.platform !== timeline.session.problem.platform) {
    throw new Error("Event does not belong to this mentoring session.");
  }
  const previousDecision = timeline.decisions.find((decision) => decision.triggeredByEventId === event.eventId);
  if (timeline.events.some((stored) => stored.eventId === event.eventId)) {
    if (previousDecision === undefined) throw new Error("Stored duplicate event has no decision record.");
    const fallbackHint = timeline.hints.find((hint) => hint.decisionId === previousDecision.decisionId);
    return { timeline, duplicate: true, decision: previousDecision, ...(fallbackHint === undefined ? {} : { fallbackHint }) };
  }
  if (timeline.session.status !== "active") throw new Error("Cannot append an event to a solved or closed mentoring session.");
  if (Date.parse(event.occurredAt) < Date.parse(timeline.session.startedAt)) {
    throw new Error("Event cannot precede its session start.");
  }

  const session = solvedSessionAfterEvent(timeline.session, event);
  const events = [...timeline.events, event];
  const decision = evaluateMentorPolicy({ session, events, currentEvent: event, configuration });
  const fallbackHint = createFallbackHint(decision);
  const next: LocalMentoringTimeline = {
    ...timeline,
    session,
    events,
    decisions: [...timeline.decisions, decision],
    hints: fallbackHint === undefined ? timeline.hints : [...timeline.hints, fallbackHint]
  };
  return { timeline: next, duplicate: false, decision, ...(fallbackHint === undefined ? {} : { fallbackHint }) };
}

export function closeLocalMentoringSession(
  timelineInput: LocalMentoringTimeline,
  closedAtInput: string,
  closeReason: Exclude<SessionCloseReason, "solved"> = "user_closed"
): LocalMentoringTimeline {
  const timeline = validateTimeline(timelineInput);
  if (timeline.session.status !== "active") throw new Error("Only an active mentoring session can be closed.");
  const closedAt = parseIsoTimestamp(closedAtInput, "session.endedAt");
  if (Date.parse(closedAt) < Date.parse(timeline.session.startedAt)) throw new Error("A session cannot close before it starts.");
  return {
    ...timeline,
    session: {
      ...timeline.session,
      status: "closed",
      endedAt: closedAt,
      closeReason
    }
  };
}
