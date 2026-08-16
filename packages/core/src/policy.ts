import {
  isHintLevel,
  parseIsoTimestamp,
  parseMentorEvent,
  parseMentoringSession,
  parseStructuredHint,
  type GeneratedHint,
  type HintLevel,
  type LearnerState,
  type MentorEvent,
  type MentoringSession,
  type PolicyDecision,
  type StructuredHint
} from "@adaptive-mentor/contracts";

export const POLICY_VERSION = "alpha-heuristic-v2";

/**
 * Domain-level thresholds for the minimum-intervention policy. They are kept
 * together so experimentation cannot silently change event or privacy semantics.
 */
export interface PolicyConfiguration {
  version: string;
  hintCooldownMs: number;
  inactivityThresholdMs: number;
  minimumSessionDurationMs: number;
  sustainedNoProgressMs: number;
  repeatedRunFailureThreshold: number;
  repeatedSubmissionFailureThreshold: number;
  minimumRevisionBurstsForDebugging: number;
}

export const DEFAULT_POLICY_CONFIGURATION: PolicyConfiguration = {
  version: POLICY_VERSION,
  hintCooldownMs: 90_000,
  inactivityThresholdMs: 90_000,
  minimumSessionDurationMs: 25 * 60_000,
  sustainedNoProgressMs: 15 * 60_000,
  repeatedRunFailureThreshold: 3,
  repeatedSubmissionFailureThreshold: 3,
  minimumRevisionBurstsForDebugging: 1
};

export interface PolicyInput {
  session: MentoringSession;
  events: MentorEvent[];
  currentEvent: MentorEvent;
  /** A caller may supply normalized state; otherwise the core derives it. */
  learnerState?: LearnerState;
  configuration?: Partial<PolicyConfiguration>;
}

function timestamp(value: string): number {
  return Date.parse(value);
}

function eventsOfType(events: MentorEvent[], eventType: MentorEvent["eventType"]): MentorEvent[] {
  return events.filter((event) => event.eventType === eventType);
}

function countOutcomes(
  events: MentorEvent[],
  eventType: "run_result" | "submission_result",
  outcomes: string[]
): number {
  if (eventType === "run_result") {
    return events.filter((event) => event.eventType === "run_result" && outcomes.includes(event.payload.outcome)).length;
  }
  return events.filter((event) => event.eventType === "submission_result" && outcomes.includes(event.payload.outcome)).length;
}

function isAcceptedSubmission(event: MentorEvent): boolean {
  return event.eventType === "submission_result" && event.payload.outcome === "accepted";
}

function isSuccessfulRun(event: MentorEvent): boolean {
  return event.eventType === "run_result" && event.payload.outcome === "passed";
}

function isPassiveEvent(event: MentorEvent): boolean {
  return event.eventType === "session_started" || event.eventType === "hint_rendered" || event.eventType === "hint_render_acknowledged";
}

function assertValidConfiguration(configuration: PolicyConfiguration): PolicyConfiguration {
  const positiveDurations: Array<"hintCooldownMs" | "inactivityThresholdMs" | "minimumSessionDurationMs" | "sustainedNoProgressMs"> = [
    "hintCooldownMs",
    "inactivityThresholdMs",
    "minimumSessionDurationMs",
    "sustainedNoProgressMs"
  ];
  for (const key of positiveDurations) {
    if (!Number.isFinite(configuration[key]) || configuration[key] < 0) {
      throw new Error(`Policy configuration ${key} must be a non-negative finite number.`);
    }
  }
  const positiveCounts: Array<"repeatedRunFailureThreshold" | "repeatedSubmissionFailureThreshold" | "minimumRevisionBurstsForDebugging"> = [
    "repeatedRunFailureThreshold",
    "repeatedSubmissionFailureThreshold",
    "minimumRevisionBurstsForDebugging"
  ];
  for (const key of positiveCounts) {
    if (!Number.isInteger(configuration[key]) || configuration[key] < 1) {
      throw new Error(`Policy configuration ${key} must be a positive integer.`);
    }
  }
  if (typeof configuration.version !== "string" || configuration.version.trim().length === 0 || configuration.version.length > 64) {
    throw new Error("Policy configuration version must be a non-empty string of at most 64 characters.");
  }
  return configuration;
}

export function resolvePolicyConfiguration(overrides: Partial<PolicyConfiguration> = {}): PolicyConfiguration {
  return assertValidConfiguration({ ...DEFAULT_POLICY_CONFIGURATION, ...overrides });
}

function normalizeInput(input: PolicyInput): {
  session: MentoringSession;
  events: MentorEvent[];
  currentEvent: MentorEvent;
  configuration: PolicyConfiguration;
} {
  const session = parseMentoringSession(input.session);
  const events = input.events.map((event) => parseMentorEvent(event));
  const currentEvent = parseMentorEvent(input.currentEvent);
  const eventIds = new Set<string>();
  for (const event of events) {
    if (event.sessionId !== session.sessionId || event.platform !== session.problem.platform) {
      throw new Error("Every policy event must belong to the supplied session and platform.");
    }
    if (timestamp(event.occurredAt) < timestamp(session.startedAt)) {
      throw new Error("A policy event cannot precede its session start.");
    }
    if (eventIds.has(event.eventId)) throw new Error("Policy events must have unique event IDs.");
    eventIds.add(event.eventId);
  }
  if (!eventIds.has(currentEvent.eventId)) {
    throw new Error("The current event must be included in the supplied event timeline.");
  }
  return { session, events, currentEvent, configuration: resolvePolicyConfiguration(input.configuration) };
}

/**
 * Activity is deliberately not progress. In Alpha, only a successful run or
 * accepted submission resets the time-since-progress signal.
 */
export function deriveLearnerState(
  sessionInput: MentoringSession,
  eventsInput: MentorEvent[],
  now: string,
  configurationOverrides: Partial<PolicyConfiguration> = {}
): LearnerState {
  const session = parseMentoringSession(sessionInput);
  const events = eventsInput.map((event) => parseMentorEvent(event))
    .sort((left, right) => timestamp(left.occurredAt) - timestamp(right.occurredAt));
  const configuration = resolvePolicyConfiguration(configurationOverrides);
  const nowIso = parseIsoTimestamp(now, "policy.now");
  const nowMs = timestamp(nowIso);
  const startedAtMs = timestamp(session.startedAt);
  if (nowMs < startedAtMs) throw new Error("Policy time cannot precede the session start.");

  const progressEvents = events.filter((event) => isSuccessfulRun(event) || isAcceptedSubmission(event));
  const lastProgressAt = progressEvents.length === 0
    ? startedAtMs
    : timestamp(progressEvents[progressEvents.length - 1]!.occurredAt);
  const lastHint = eventsOfType(events, "hint_rendered").at(-1);
  const lastHintAt = lastHint === undefined ? undefined : timestamp(lastHint.occurredAt);
  const idlePeriods = events.filter((event): event is Extract<MentorEvent, { eventType: "idle_period" }> => event.eventType === "idle_period");
  const hasLongIdlePeriod = idlePeriods.some((event) => event.payload.durationSeconds * 1_000 >= configuration.inactivityThresholdMs);
  const observed = {
    elapsedMs: Math.max(0, nowMs - startedAtMs),
    timeSinceProgressMs: Math.max(0, nowMs - lastProgressAt),
    meaningfulCodeRevisionBursts: events.filter((event) => event.eventType === "code_change_summary" && event.payload.meaningful && event.payload.burst).length,
    runAttempts: eventsOfType(events, "run_attempt").length,
    runFailures: countOutcomes(events, "run_result", ["failed", "compile_error", "runtime_error"]),
    submissionAttempts: eventsOfType(events, "submission_attempt").length,
    submissionFailures: countOutcomes(events, "submission_result", ["wrong_answer", "time_limit", "runtime_error", "compile_error"]),
    idlePeriods: idlePeriods.length,
    hasSolved: session.status === "solved" || events.some(isAcceptedSubmission),
    recentlyIntervened: lastHintAt !== undefined && nowMs - lastHintAt < configuration.hintCooldownMs
  };
  const possibleStruggle = !observed.hasSolved && (
    observed.runFailures >= configuration.repeatedRunFailureThreshold ||
    observed.submissionFailures >= configuration.repeatedSubmissionFailureThreshold ||
    (observed.elapsedMs >= configuration.minimumSessionDurationMs && observed.timeSinceProgressMs >= configuration.sustainedNoProgressMs) ||
    hasLongIdlePeriod
  );
  return {
    observed,
    interpretations: {
      possibleStruggle,
      interventionEligible: false
    }
  };
}

function makeDecision(
  input: { session: MentoringSession; currentEvent: MentorEvent; configuration: PolicyConfiguration },
  state: LearnerState,
  level: HintLevel,
  reasonCode: PolicyDecision["reasonCode"],
  reason: string
): PolicyDecision {
  return {
    decisionId: `decision:${input.session.sessionId}:${input.currentEvent.eventId}:${input.configuration.version}`,
    sessionId: input.session.sessionId,
    triggeredByEventId: input.currentEvent.eventId,
    policyVersion: input.configuration.version,
    shouldIntervene: level > 0,
    approvedMaximumHintLevel: level,
    reasonCode,
    reason,
    learnerState: state
  };
}

/**
 * Inspectable Alpha policy. It is the sole authority for whether to interrupt
 * and what maximum hint level is allowed; hint generation cannot escalate it.
 */
export function evaluateMentorPolicy(input: PolicyInput): PolicyDecision {
  const normalized = normalizeInput(input);
  const derivedState = input.learnerState ?? deriveLearnerState(
    normalized.session,
    normalized.events,
    normalized.currentEvent.occurredAt,
    normalized.configuration
  );
  const state: LearnerState = {
    observed: derivedState.observed,
    interpretations: {
      possibleStruggle: derivedState.interpretations.possibleStruggle,
      interventionEligible: normalized.session.status === "active" &&
        !derivedState.observed.hasSolved &&
        !isPassiveEvent(normalized.currentEvent) &&
        (!derivedState.observed.recentlyIntervened || normalized.currentEvent.eventType === "manual_hint_requested") &&
        (derivedState.interpretations.possibleStruggle || normalized.currentEvent.eventType === "manual_hint_requested")
    }
  };

  if (normalized.session.status === "solved" || state.observed.hasSolved) {
    return makeDecision(normalized, state, 0, "session_solved", "The problem is already solved; preserve the learner's momentum.");
  }
  if (normalized.session.status === "closed") {
    return makeDecision(normalized, state, 0, "session_closed", "This attempt is closed, so no new intervention is allowed.");
  }
  if (isPassiveEvent(normalized.currentEvent)) {
    return makeDecision(normalized, state, 0, "non_intervention_event", "This behavioural event records lifecycle information but does not request an intervention.");
  }
  if (state.observed.recentlyIntervened && normalized.currentEvent.eventType !== "manual_hint_requested") {
    return makeDecision(normalized, state, 0, "cooldown_active", "A hint was shown recently, so wait for an outcome before interrupting again.");
  }
  if (
    state.observed.runFailures >= normalized.configuration.repeatedRunFailureThreshold &&
    state.observed.meaningfulCodeRevisionBursts >= normalized.configuration.minimumRevisionBurstsForDebugging
  ) {
    return makeDecision(normalized, state, 4, "repeated_run_failures", "Several failed runs after revisions suggest an implementation-level debugging block.");
  }
  if (state.observed.submissionFailures >= normalized.configuration.repeatedSubmissionFailureThreshold) {
    return makeDecision(normalized, state, 2, "repeated_submission_failures", "Repeated failed submissions suggest a directional nudge may be useful.");
  }
  if (
    normalized.currentEvent.eventType === "idle_period" &&
    normalized.currentEvent.payload.durationSeconds * 1_000 >= normalized.configuration.inactivityThresholdMs
  ) {
    return makeDecision(normalized, state, 1, "inactivity_threshold", "A sustained idle period can justify one minimal check-in.");
  }
  if (
    state.observed.elapsedMs >= normalized.configuration.minimumSessionDurationMs &&
    state.observed.timeSinceProgressMs >= normalized.configuration.sustainedNoProgressMs
  ) {
    return makeDecision(normalized, state, 1, "sustained_no_progress", "The learner has had a sustained period without observable progress.");
  }
  if (normalized.currentEvent.eventType === "manual_hint_requested") {
    return makeDecision(normalized, state, 1, "manual_hint_request", "The learner explicitly requested a minimal conceptual nudge.");
  }
  return makeDecision(normalized, state, 0, "normal_exploration", "Current behaviour looks like normal exploration; do not interrupt.");
}

/** Local, deterministic fallback. It remains available when no provider exists. */
export function createFallbackHint(decision: PolicyDecision): GeneratedHint | undefined {
  if (!decision.shouldIntervene || decision.approvedMaximumHintLevel === 0) return undefined;
  const common = "Try a tiny example by hand before changing the implementation.";
  const byLevel: Record<Exclude<HintLevel, 0>, Omit<StructuredHint, "level">> = {
    1: {
      title: "Conceptual nudge",
      guidance: [common, "What property must remain true after each step of your approach?"],
      reflectionQuestion: "Can you state the invariant in one sentence?"
    },
    2: {
      title: "Directional hint",
      guidance: [common, "Compare the information you need at each step with the information your current approach retains."],
      reflectionQuestion: "What extra state would let you avoid redoing work?"
    },
    3: {
      title: "Approach hint",
      guidance: [common, "Name the data-structure or traversal pattern that best represents the state you need to carry forward."],
      reflectionQuestion: "How would that pattern change your time complexity?"
    },
    4: {
      title: "Debugging guidance",
      guidance: ["Trace the smallest failing input line by line.", "Check your loop bounds, initial values, and the moment each state variable changes."],
      reflectionQuestion: "At the first incorrect step, which value differs from what you expected?"
    },
    5: {
      title: "Explicit explanation",
      guidance: ["Pause and articulate the intended algorithm in your own words before reading any explanation."],
      reflectionQuestion: "Which part of the approach would you now implement yourself?"
    }
  };
  const level = decision.approvedMaximumHintLevel;
  return {
    hintId: `hint:${decision.decisionId}:fallback`,
    decisionId: decision.decisionId,
    content: { level, ...byLevel[level] }
  };
}

/** Pre-render validation for a future provider response; it never grants policy authority. */
export function validateStructuredHint(hint: StructuredHint, maximumLevel: HintLevel): StructuredHint {
  const validatedHint = parseStructuredHint(hint);
  if (!isHintLevel(maximumLevel)) throw new Error("The policy-approved maximum hint level is invalid.");
  const allText = [validatedHint.title, ...validatedHint.guidance, validatedHint.reflectionQuestion].join(" ");
  if (validatedHint.level > maximumLevel) throw new Error("Model output exceeds the policy-approved hint level.");
  if (/```|[{};]|\b(?:class|function|def|return|import|package|public|private|static)\b|\b(?:for|while|if)\s*\(|\b[A-Za-z_$][\w$]*\s*=(?!=)/i.test(allText)) {
    throw new Error("Hint appears to contain implementation code and cannot be rendered.");
  }
  return validatedHint;
}
