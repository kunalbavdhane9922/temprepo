# Adaptive AI Mentor — Whole Code and Architecture

This is a Phase 3 snapshot of the hand-authored repository source. It excludes generated directories (`node_modules/`, `dist/`, `.test-dist/`) and the dependency lockfile.

## Architecture

```text
LeetCode DOM adapter (platform-local)
  -> normalized behavioural observations
  -> extension event broker
  -> MV3 worker coordinator
  -> bounded IndexedDB sessions, events, decisions, hints, and future-sync outbox
  -> shared contracts/core policy
  -> Shadow-DOM mentor panel
```

LeetCode selectors remain isolated in the adapter; the policy core is platform independent. Session IDs, event IDs, decisions, and hints are distinct. Local data controls use small chrome settings plus IndexedDB data clear.

## File locations

```text
D:\College\Projects\Personal\coder_ai\
├── apps\api\
├── apps\extension\
│   ├── src\platform\             # LeetCode adapter and SPA routing
│   ├── src\storage\              # bounded IndexedDB and settings
│   ├── src\ui\                   # Shadow-DOM panel
│   └── test\                      # fixture-backed extension tests
├── docs\alpha-architecture.md
├── packages\contracts\
├── packages\core\
├── .github\workflows\ci.yml
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── tsconfig.json
```

## Complete source

### `<<<FILE:package.json`

```json
{
  "name": "adaptive-ai-mentor",
  "version": "0.1.0",
  "private": true,
  "packageManager": "pnpm@11.16.0",
  "engines": {
    "node": ">=24.14.0 <25",
    "pnpm": ">=11.16.0 <12"
  },
  "scripts": {
    "build": "pnpm typecheck && pnpm --filter @adaptive-mentor/extension build",
    "typecheck": "tsc -b --pretty false && pnpm --filter @adaptive-mentor/extension typecheck",
    "test": "pnpm build && pnpm --filter @adaptive-mentor/core test && pnpm --filter @adaptive-mentor/extension test",
    "ci": "pnpm typecheck && pnpm test",
    "dev:api": "pnpm --filter @adaptive-mentor/api dev",
    "dev:extension": "pnpm --filter @adaptive-mentor/extension dev"
  },
  "devDependencies": {
    "@types/chrome": "^0.1.36",
    "@types/node": "^24.10.0",
    "esbuild": "^0.25.0",
    "typescript": "^5.9.0"
  }
}

```

### `pnpm-workspace.yaml`

```yaml
packages:
  - "apps/*"
  - "packages/*"
allowBuilds:
  esbuild: true

```

### `tsconfig.base.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "strict": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true
  }
}


```

### `tsconfig.json`

```json
{
  "files": [],
  "references": [
    { "path": "./packages/contracts" },
    { "path": "./packages/core" },
    { "path": "./apps/api" }
  ]
}

```

### `README.md`

```text
# Adaptive AI Mentor

A learning-first Chrome extension for supported LeetCode problems. It aims to help users solve problems independently through minimal, behaviour-aware hints rather than generating a solution.

This repository currently contains the **Alpha foundation** described in the PRD:

- a Manifest V3 extension that stores privacy-minimised events locally;
- a shared, typed learner-state and transparent hint policy;
- a safe local fallback hint renderer and output validator for a future AI gateway;
- a minimal HTTP API boundary for local policy evaluation.

## Workspace layout

| Path | Purpose |
| --- | --- |
| `apps/extension` | LeetCode content script, MV3 service worker, and in-page mentor panel |
| `apps/api` | Minimal local policy API; not an authenticated production service |
| `packages/contracts` | Versioned platform/session/event/hint contracts |
| `packages/core` | Privacy guard, learner-state derivation, and heuristic policy |
| `docs/alpha-architecture.md` | PRD-to-implementation map and unresolved decisions |

## Run locally

Use Node 24.14+ and pnpm 11.16+ (the supported ranges are enforced in `package.json`).

```powershell
pnpm install
pnpm test
pnpm build
```

`pnpm typecheck` builds the internal TypeScript project references so every package resolves the declarations from the same clean source state.

To try the extension, open `chrome://extensions`, enable **Developer mode**, select **Load unpacked**, and choose `apps/extension/dist`. Open a supported LeetCode problem and use **Ask for a small nudge**.

To run the local API:

```powershell
pnpm dev:api
```

Then visit `http://localhost:8787/health`.

## What is intentionally not in Alpha

No raw source code is collected, synchronised, or sent to a model provider. There is no account system, database, API key in the extension, cloud sync, or production AI integration yet. Those require the product decisions listed in [the Alpha architecture](docs/alpha-architecture.md).

```

### `.github/workflows/ci.yml`

```yaml
name: Validate

on:
  push:
  pull_request:

permissions:
  contents: read

jobs:
  validate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
        with:
          version: 11.16.0
      - uses: actions/setup-node@v4
        with:
          node-version: 24.14.0
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm typecheck
      - run: pnpm test
      - run: pnpm build

```

### `docs/alpha-architecture.md`

```text
# Alpha architecture

## Product boundary

The Alpha is a local, offline-first Chrome extension for supported LeetCode problem attempts. It observes bounded behavioural signals, applies the shared minimum-intervention policy locally, and renders deterministic fallback hints. It does not implement accounts, authentication, cloud synchronization, a database service, analytics, deployment, dashboards, or a model provider.

```text
LeetCode DOM (adapter-local only)
  -> normalized, source-free observations
  -> content-side event broker
  -> validated extension messages
  -> MV3 worker coordinator
  -> bounded IndexedDB timeline + future-sync outbox
  -> shared contracts/core policy
  -> Shadow-DOM mentor panel
```

The shared contracts and core packages remain platform-independent. They know nothing about LeetCode routes, selectors, Monaco, buttons, or `MutationObserver`.

## Platform adapter boundary

`LeetCodeAdapter` is the only module that contains LeetCode DOM and route assumptions. It:

- recognizes `leetcode.com/problems/<lowercase-slug>/` routes and uses the slug as stable problem identity;
- reads title and difficulty only as optional display metadata;
- attaches a debounced listener to a narrowly selected editor and detaches it when the editor remounts;
- normalizes run/submit actions through stable data attributes, then accessibility attributes, then a tightly scoped label fallback;
- observes the `#app` scope when available, inspects only added result candidates, converts result text immediately to an enum, and discards the raw text.

The final text fallback and result selectors are intentional fragility points: LeetCode does not publish a stable extension DOM contract. They are isolated in `src/platform/leetcode-adapter.ts` and covered by fixtures; a release still needs manual validation against the current website.

`RouteMonitor` instruments History API navigation and `popstate`. The lifecycle controller closes an active non-solved attempt as `abandoned`, stops all adapter observers, and starts a fresh attempt on a new problem route. Going back to a previous slug deliberately creates a new session. A content-script singleton disposes an earlier controller before reinitialization, preventing duplicate panels, listeners, and observers.

## Event broker and worker boundary

The adapter emits `NormalizedObservation` values, not policy calls or DOM objects. `ExtensionEventBroker` validates timestamp/problem inputs, uses the observation ID as the stable event ID, de-duplicates in-flight and completed deliveries, and associates each event with the active service-worker-issued session ID. It retains an event ID across a response retry, so a duplicate delivery is harmless under the Phase 2 core idempotency rules.

The MV3 worker is a coordinator only. `ExtensionMessageCoordinator` validates each message, loads the corresponding persistent timeline, binds extension producer metadata, runs the shared privacy and contract validation, applies the policy, and saves the result. Every asynchronous listener path returns an explicit success/failure response and has a terminal `catch`, preventing unhandled message rejections. A newly created coordinator can load an existing timeline, so worker restart does not lose the attempt.

## Local storage, offline behavior, and controls

`IndexedDbLocalTimelineStore` stores sessions, events, decisions, hints, and outbox entries in separate object stores. It reconstructs an in-memory timeline only to apply one event. Events are retained in a small outbox shape (`eventId`, session ID, timestamp, retry count, status) ready for a future synchronization phase; this phase performs no network synchronization.

Limits are explicit and configurable in `DEFAULT_LOCAL_STORAGE_LIMITS`: 1,000 total events, 250 events per session, 25 solved sessions, 25 closed sessions, and three future-sync retry attempts. Retention removes the oldest terminal sessions first, then the oldest events, together with their derived decisions, hints, and outbox records. A storage failure becomes an explicit response rather than silently dropping an event.

`chrome.storage.local` contains only the small `{ paused }` tracking setting. The panel provides keyboard-accessible buttons to pause/resume behavioural capture and clear all local mentor data. While paused, the extension records no new behavioural events or sessions. No source code, raw editor text, or arbitrary result text is stored or sent anywhere.

## Session, learner state, and hint authority

A `MentoringSession` is one attempt. It is separate from events and has the Phase 2 lifecycle: `active`, `solved`, or `closed`, with an explicit terminal timestamp/reason. Session IDs, decision IDs, and hint IDs remain distinct. The local fallback hint is available without a server.

Observed learner signals remain bounded facts: elapsed time, time since a successful run or accepted submission, revision bursts, run/submission outcomes, idle periods, solved state, and recent intervention. Typing is activity, not progress. The shared policy remains the sole authority for whether to intervene and the approved maximum level; no adapter, UI, or future model may escalate that level.

## Tests and remaining fragility

The extension test harness bundles TypeScript tests for Node and uses fixtures/mocks rather than the live website. Coverage includes route/problem extraction, changed UI labels, missing metadata/editor, result/action normalization, broker deduplication, repeated lifecycle initialization, SPA switches/back navigation, worker restart persistence, outbox retention/retries/failure, malformed/stale/paused messages, and raw-payload rejection.

Known limitations are intentionally local to the adapter: selectors and result interpretation can break when LeetCode changes its SPA DOM; there is no explicit â€œend attemptâ€ panel action beyond navigation/pause; and the future outbox is retained locally but never sent. A later phase should add user-facing adapter health, live compatibility validation, and a reviewed synchronization protocol before any cloud work.

```

### `packages/contracts/package.json`

```json
{
  "name": "@adaptive-mentor/contracts",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc -b",
    "typecheck": "tsc -p tsconfig.json --noEmit"
  }
}

```

### `packages/contracts/tsconfig.json`

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "composite": true,
    "rootDir": "src",
    "outDir": "dist",
    "declaration": true
  },
  "include": ["src/**/*.ts"]
}

```

### `packages/contracts/src/index.ts`

```ts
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

```

### `packages/core/package.json`

```json
{
  "name": "@adaptive-mentor/core",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": {
      "types": "./dist/index.d.ts",
      "default": "./dist/index.js"
    }
  },
  "scripts": {
    "build": "tsc -b",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "node --test test"
  },
  "dependencies": {
    "@adaptive-mentor/contracts": "workspace:*"
  }
}

```

### `packages/core/tsconfig.json`

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "composite": true,
    "rootDir": "src",
    "outDir": "dist",
    "declaration": true
  },
  "include": ["src/**/*.ts"],
  "references": [
    { "path": "../contracts" }
  ]
}

```

### `packages/core/src/index.ts`

```ts
export * from "./policy.js";
export * from "./privacy.js";
export * from "./session.js";

```

### `packages/core/src/privacy.ts`

```ts
import { ContractValidationError, parseMentorEvent, type MentorEvent } from "@adaptive-mentor/contracts";

export class PrivacyViolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PrivacyViolationError";
  }
}

/**
 * Accept only the explicit behavioural payloads defined by the shared contract.
 * This is intentionally an allow-list: unrecognised fields, nested objects, and
 * arbitrary source-like strings cannot cross the event boundary.
 */
export function parsePrivacySafeEvent(input: unknown): MentorEvent {
  try {
    return parseMentorEvent(input);
  } catch (error) {
    const message = error instanceof ContractValidationError ? error.message : "Event does not match the privacy-safe contract.";
    throw new PrivacyViolationError(message);
  }
}

export function assertPrivacySafeEvent(input: unknown): asserts input is MentorEvent {
  void parsePrivacySafeEvent(input);
}

```

### `packages/core/src/policy.ts`

```ts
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

```

### `packages/core/src/session.ts`

```ts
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

```

### `packages/core/test/contracts.test.mjs`

```js
import assert from "node:assert/strict";
import test from "node:test";
import {
  ContractValidationError,
  parseMentorDecisionRequest,
  parseMentorEvent,
  parseMentoringSession
} from "@adaptive-mentor/contracts";
import { PrivacyViolationError, parsePrivacySafeEvent } from "../dist/index.js";

const startedAt = "2026-08-15T09:00:00.000Z";

function event(overrides = {}) {
  return {
    schemaVersion: 2,
    eventId: "event-1",
    sessionId: "session-1",
    eventType: "code_change_summary",
    occurredAt: "2026-08-15T09:01:00.000Z",
    producer: "extension",
    producerVersion: "0.1.0",
    platform: "leetcode",
    payload: { meaningful: true, burst: true },
    ...overrides
  };
}

function session(overrides = {}) {
  return {
    schemaVersion: 2,
    sessionId: "session-1",
    problem: { platform: "leetcode", problemSlug: "two-sum" },
    startedAt,
    status: "active",
    ...overrides
  };
}

test("accepts a versioned behavioural event envelope", () => {
  const parsed = parseMentorEvent(event());
  assert.equal(parsed.eventType, "code_change_summary");
  assert.deepEqual(parsed.payload, { meaningful: true, burst: true });
  assert.equal(parsed.sessionId, "session-1");
});

test("rejects invalid event shapes, missing fields, and unsupported schemas", () => {
  assert.throws(() => parseMentorEvent(event({ schemaVersion: 1 })), /must be version 2/);
  assert.throws(() => parseMentorEvent(event({ eventType: "telemetry" })), /not supported/);
  const missingProducer = event();
  delete missingProducer.producer;
  assert.throws(() => parseMentorEvent(missingProducer), ContractValidationError);
  assert.throws(() => parseMentorEvent(event({ eventType: "run_result", payload: undefined })), ContractValidationError);
  assert.throws(() => parseMentorEvent(event({ eventType: "run_result", payload: { outcome: "passed", detail: "raw output" } })), ContractValidationError);
});

test("rejects invalid event timestamps", () => {
  assert.throws(
    () => parseMentorEvent(event({ occurredAt: "2026-02-30T09:00:00.000Z" })),
    /not a real UTC timestamp/
  );
  assert.throws(
    () => parseMentorEvent(event({ occurredAt: "2026-08-15T09:00:00Z" })),
    /canonical UTC/
  );
});

test("rejects duplicate events in a decision timeline", () => {
  const first = event();
  const second = event({ occurredAt: "2026-08-15T09:02:00.000Z" });
  assert.throws(
    () => parseMentorDecisionRequest({ session: session(), events: [first, second], currentEvent: first }),
    /must be unique/
  );
});

test("enforces active, solved, and closed session lifecycle contracts", () => {
  assert.equal(parseMentoringSession(session()).status, "active");
  assert.equal(parseMentoringSession(session({
    status: "solved",
    endedAt: "2026-08-15T09:05:00.000Z",
    closeReason: "solved"
  })).status, "solved");
  assert.equal(parseMentoringSession(session({
    status: "closed",
    endedAt: "2026-08-15T09:05:00.000Z",
    closeReason: "abandoned"
  })).status, "closed");
  assert.throws(() => parseMentoringSession(session({ status: "active", closeReason: "user_closed" })), /active session/);
});

test("privacy boundary rejects raw code, disguised source fields, and malformed payloads", () => {
  assert.throws(
    () => parsePrivacySafeEvent(event({ payload: { meaningful: true, burst: true, source: "class Solution { }" } })),
    PrivacyViolationError
  );
  assert.throws(
    () => parsePrivacySafeEvent(event({ payload: { meaningful: true, burst: true, notes: "return answer;" } })),
    PrivacyViolationError
  );
  assert.throws(
    () => parsePrivacySafeEvent(event({ payload: "function solve() {}" })),
    PrivacyViolationError
  );
});

```

### `packages/core/test/policy.test.mjs`

```js
import assert from "node:assert/strict";
import test from "node:test";
import {
  createFallbackHint,
  evaluateMentorPolicy,
  validateStructuredHint
} from "../dist/index.js";

const start = "2026-08-15T09:00:00.000Z";
let sequence = 0;

function event(eventType, occurredAt, payload) {
  sequence += 1;
  return {
    schemaVersion: 2,
    eventId: `event-${sequence}`,
    sessionId: "session-1",
    eventType,
    occurredAt,
    producer: "extension",
    producerVersion: "0.1.0",
    platform: "leetcode",
    ...(payload === undefined ? {} : { payload })
  };
}

function session(overrides = {}) {
  return {
    schemaVersion: 2,
    sessionId: "session-1",
    problem: { platform: "leetcode", problemSlug: "two-sum" },
    startedAt: start,
    status: "active",
    ...overrides
  };
}

function decide(events, currentEvent = events.at(-1), sessionOverrides = {}) {
  return evaluateMentorPolicy({ session: session(sessionOverrides), events, currentEvent });
}

test("does not interrupt normal exploration and provides a deterministic decision ID", () => {
  const current = event("code_change_summary", "2026-08-15T09:04:00.000Z", { meaningful: true, burst: true });
  const result = decide([current]);
  assert.equal(result.shouldIntervene, false);
  assert.equal(result.approvedMaximumHintLevel, 0);
  assert.equal(result.reasonCode, "normal_exploration");
  assert.equal(result.decisionId, "decision:session-1:event-1:alpha-heuristic-v2");
});

test("honours an explicit request with a local fallback hint", () => {
  const current = event("manual_hint_requested", "2026-08-15T09:01:00.000Z", { userInitiated: true });
  const result = decide([current]);
  const hint = createFallbackHint(result);
  assert.equal(result.approvedMaximumHintLevel, 1);
  assert.equal(result.reasonCode, "manual_hint_request");
  assert.equal(hint?.decisionId, result.decisionId);
  assert.equal(hint?.content.title, "Conceptual nudge");
});

test("offers debugging guidance after repeated failed runs following activity", () => {
  const events = [
    event("code_change_summary", "2026-08-15T09:01:00.000Z", { meaningful: true, burst: true }),
    event("run_result", "2026-08-15T09:02:00.000Z", { outcome: "runtime_error" }),
    event("run_result", "2026-08-15T09:03:00.000Z", { outcome: "runtime_error" }),
    event("run_result", "2026-08-15T09:04:00.000Z", { outcome: "runtime_error" })
  ];
  const result = decide(events);
  assert.equal(result.approvedMaximumHintLevel, 4);
  assert.equal(result.reasonCode, "repeated_run_failures");
  assert.equal(result.learnerState.observed.meaningfulCodeRevisionBursts, 1);
});

test("uses a directional hint after repeated failed submissions", () => {
  const events = [
    event("submission_result", "2026-08-15T09:02:00.000Z", { outcome: "wrong_answer" }),
    event("submission_result", "2026-08-15T09:03:00.000Z", { outcome: "time_limit" }),
    event("submission_result", "2026-08-15T09:04:00.000Z", { outcome: "wrong_answer" })
  ];
  const result = decide(events);
  assert.equal(result.approvedMaximumHintLevel, 2);
  assert.equal(result.reasonCode, "repeated_submission_failures");
});

test("does not treat typing as progress during a sustained no-progress period", () => {
  const current = event("code_change_summary", "2026-08-15T09:30:00.000Z", { meaningful: true, burst: true });
  const result = decide([current]);
  assert.equal(result.approvedMaximumHintLevel, 1);
  assert.equal(result.reasonCode, "sustained_no_progress");
  assert.equal(result.learnerState.observed.timeSinceProgressMs, 30 * 60_000);
});

test("uses the configured inactivity threshold for one minimal check-in", () => {
  const current = event("idle_period", "2026-08-15T09:03:00.000Z", { durationSeconds: 90 });
  const result = decide([current]);
  assert.equal(result.approvedMaximumHintLevel, 1);
  assert.equal(result.reasonCode, "inactivity_threshold");
});

test("respects cooldown for automatic hints but lets a learner ask again", () => {
  const rendered = event("hint_rendered", "2026-08-15T09:04:20.000Z", {
    decisionId: "decision-prior",
    hintId: "hint-prior",
    level: 1
  });
  const automatic = event("run_result", "2026-08-15T09:04:30.000Z", { outcome: "runtime_error" });
  const automaticDecision = decide([rendered, automatic]);
  assert.equal(automaticDecision.reasonCode, "cooldown_active");
  const manual = event("manual_hint_requested", "2026-08-15T09:04:40.000Z", { userInitiated: true });
  assert.equal(decide([rendered, manual]).reasonCode, "manual_hint_request");
});

test("never intervenes for solved sessions or passive rendering events", () => {
  const solved = event("submission_result", "2026-08-15T09:05:00.000Z", { outcome: "accepted" });
  assert.equal(decide([solved], solved, {
    status: "solved",
    endedAt: "2026-08-15T09:05:00.000Z",
    closeReason: "solved"
  }).reasonCode, "session_solved");
  const rendered = event("hint_rendered", "2026-08-15T09:02:00.000Z", { decisionId: "decision-x", hintId: "hint-x", level: 1 });
  assert.equal(decide([rendered]).reasonCode, "non_intervention_event");
});

test("validates fallback/provider hints for level, shape, length, count, and code leakage", () => {
  const valid = { level: 1, title: "Think in invariants", guidance: ["Trace one small input."], reflectionQuestion: "What remains true?" };
  assert.deepEqual(validateStructuredHint(valid, 1), valid);
  assert.throws(() => validateStructuredHint({ ...valid, level: 3 }, 1), /exceeds/);
  assert.throws(() => validateStructuredHint({ ...valid, title: "x".repeat(101) }, 1), /at most 100/);
  assert.throws(() => validateStructuredHint({ ...valid, guidance: ["a", "b", "c", "d", "e"] }, 1), /one to four/);
  assert.throws(() => validateStructuredHint({ ...valid, reflectionQuestion: 42 }, 1), /must be a string/);
  assert.throws(() => validateStructuredHint({ ...valid, guidance: ["for (let i = 0; i < n; i++) {}"] }, 1), /implementation code/);
});

```

### `packages/core/test/timeline.test.mjs`

```js
import assert from "node:assert/strict";
import test from "node:test";
import {
  applyMentorEvent,
  closeLocalMentoringSession,
  createLocalMentoringTimeline
} from "../dist/index.js";

const problem = { platform: "leetcode", problemSlug: "two-sum" };
const startedAt = "2026-08-15T09:00:00.000Z";

function event(sessionId, eventId, eventType, occurredAt, payload) {
  return {
    schemaVersion: 2,
    eventId,
    sessionId,
    eventType,
    occurredAt,
    producer: "extension",
    producerVersion: "0.1.0",
    platform: "leetcode",
    ...(payload === undefined ? {} : { payload })
  };
}

test("creates independent attempts when a learner returns to the same problem", () => {
  const first = createLocalMentoringTimeline(problem, "attempt-1", startedAt);
  const second = createLocalMentoringTimeline(problem, "attempt-2", startedAt);
  assert.equal(first.session.problem.problemSlug, second.session.problem.problemSlug);
  assert.notEqual(first.session.sessionId, second.session.sessionId);
});

test("solves and closes sessions through explicit lifecycle transitions", () => {
  const active = createLocalMentoringTimeline(problem, "attempt-1", startedAt);
  const solved = applyMentorEvent(active, event("attempt-1", "accepted-1", "submission_result", "2026-08-15T09:05:00.000Z", { outcome: "accepted" })).timeline;
  assert.equal(solved.session.status, "solved");
  assert.equal(solved.session.closeReason, "solved");
  assert.throws(() => applyMentorEvent(solved, event("attempt-1", "later-1", "run_attempt", "2026-08-15T09:06:00.000Z")), /solved or closed/);

  const closed = closeLocalMentoringSession(createLocalMentoringTimeline(problem, "attempt-2", startedAt), "2026-08-15T09:06:00.000Z", "abandoned");
  assert.equal(closed.session.status, "closed");
  assert.equal(closed.session.closeReason, "abandoned");
});

test("ignores duplicate delivery without duplicating decisions, hints, or learner state", () => {
  const timeline = createLocalMentoringTimeline(problem, "attempt-1", startedAt);
  const manualRequest = event("attempt-1", "manual-1", "manual_hint_requested", "2026-08-15T09:01:00.000Z", { userInitiated: true });
  const first = applyMentorEvent(timeline, manualRequest);
  const duplicate = applyMentorEvent(first.timeline, manualRequest);
  assert.equal(first.duplicate, false);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.decision.decisionId, first.decision.decisionId);
  assert.equal(duplicate.timeline.events.length, 1);
  assert.equal(duplicate.timeline.decisions.length, 1);
  assert.equal(duplicate.timeline.hints.length, 1);
});

```

### `apps/api/package.json`

```json
{
  "name": "@adaptive-mentor/api",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "tsc -b",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "dev": "pnpm build && node --watch dist/server.js",
    "start": "node dist/server.js"
  },
  "dependencies": {
    "@adaptive-mentor/contracts": "workspace:*",
    "@adaptive-mentor/core": "workspace:*"
  }
}

```

### `apps/api/tsconfig.json`

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "composite": true,
    "rootDir": "src",
    "outDir": "dist",
    "declaration": true,
    "types": ["node"]
  },
  "include": ["src/**/*.ts"],
  "references": [
    { "path": "../../packages/contracts" },
    { "path": "../../packages/core" }
  ]
}

```

### `apps/api/src/server.ts`

```ts
import { createServer } from "node:http";
import { createFallbackHint, evaluateMentorPolicy } from "@adaptive-mentor/core";
import { parseMentorDecisionRequest } from "@adaptive-mentor/contracts";

const port = Number(process.env.PORT ?? "8787");

function sendJson(response: import("node:http").ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": "content-type, authorization"
  });
  response.end(JSON.stringify(body));
}

async function readJson(request: import("node:http").IncomingMessage): Promise<unknown> {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 100_000) throw new Error("Request body is too large.");
  }
  return JSON.parse(body || "{}");
}

const server = createServer(async (request, response) => {
  if (request.method === "OPTIONS") return sendJson(response, 204, {});
  if (request.method === "GET" && request.url === "/health") {
    return sendJson(response, 200, { status: "ok", service: "adaptive-mentor-api" });
  }
  if (request.method === "POST" && request.url === "/v1/mentor/decision") {
    try {
      const input = parseMentorDecisionRequest(await readJson(request));
      const decision = evaluateMentorPolicy(input);
      const fallbackHint = createFallbackHint(decision);
      return sendJson(response, 200, { decision, ...(fallbackHint === undefined ? {} : { fallbackHint }) });
    } catch (error) {
      return sendJson(response, 400, { error: error instanceof Error ? error.message : "Invalid request." });
    }
  }
  return sendJson(response, 404, { error: "Not found." });
});

server.listen(port, () => {
  console.info(`Adaptive AI Mentor API listening on http://localhost:${port}`);
});

```

### `apps/extension/package.json`

```json
{
  "name": "@adaptive-mentor/extension",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "build": "node scripts/build.mjs",
    "dev": "node scripts/build.mjs --watch",
    "typecheck": "tsc -p tsconfig.json --noEmit",
    "test": "node scripts/test.mjs"
  },
  "dependencies": {
    "@adaptive-mentor/contracts": "workspace:*",
    "@adaptive-mentor/core": "workspace:*"
  }
}

```

### `apps/extension/tsconfig.json`

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "noEmit": true,
    "types": ["chrome"]
  },
  "include": ["src/**/*.ts"]
}


```

### `apps/extension/manifest.json`

```json
{
  "manifest_version": 3,
  "name": "Adaptive AI Mentor",
  "description": "A learning-first coding mentor that gives calibrated hints on supported LeetCode problems.",
  "version": "0.1.0",
  "minimum_chrome_version": "114",
  "permissions": ["storage"],
  "host_permissions": ["https://leetcode.com/*", "https://www.leetcode.com/*"],
  "background": {
    "service_worker": "service-worker.js",
    "type": "module"
  },
  "content_scripts": [
    {
      "matches": ["https://leetcode.com/problems/*", "https://www.leetcode.com/problems/*"],
      "js": ["content.js"],
      "run_at": "document_idle"
    }
  ],
  "action": {
    "default_title": "Adaptive AI Mentor"
  }
}


```

### `apps/extension/scripts/build.mjs`

```js
import { build, context } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";

const watch = process.argv.includes("--watch");
const common = {
  bundle: true,
  format: "esm",
  target: ["chrome114"],
  outdir: "dist",
  sourcemap: true,
  logLevel: "info"
};

await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
await cp("manifest.json", "dist/manifest.json");

const config = {
  ...common,
  entryPoints: ["src/service-worker.ts", "src/content.ts"]
};

if (watch) {
  const builder = await context(config);
  await builder.watch();
  console.info("Watching extension source files. Load apps/extension/dist as an unpacked extension.");
} else {
  await build(config);
}

```

### `apps/extension/scripts/test.mjs`

```js
import { build } from "esbuild";
import { readdir, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const testDirectory = resolve("test");
const outputDirectory = resolve(".test-dist");
const workspaceRoot = fileURLToPath(new URL("../../../", import.meta.url));
const entries = (await readdir(testDirectory))
  .filter((name) => name.endsWith(".test.ts"))
  .map((name) => resolve(testDirectory, name));

if (entries.length === 0) throw new Error("No extension test files were found.");
if (!outputDirectory.startsWith(`${resolve(".")}${sep}`)) throw new Error("Refusing to remove a test directory outside the extension package.");

await rm(outputDirectory, { recursive: true, force: true });
try {
  await build({
    entryPoints: entries,
    outdir: outputDirectory,
    bundle: true,
    platform: "node",
    format: "esm",
    target: ["node24"],
    logLevel: "info",
    alias: {
      "@adaptive-mentor/contracts": resolve(workspaceRoot, "packages/contracts/src/index.ts"),
      "@adaptive-mentor/core": resolve(workspaceRoot, "packages/core/src/index.ts")
    }
  });
  const outputFiles = entries.map((entry) => {
    const basename = entry.split(sep).at(-1);
    if (basename === undefined) throw new Error("Could not resolve a test output path.");
    return resolve(outputDirectory, basename.replace(/\.ts$/, ".js"));
  });
  const child = spawn(process.execPath, ["--test", ...outputFiles], { stdio: "inherit" });
  const [exitCode] = await once(child, "exit");
  if (exitCode !== 0) process.exitCode = exitCode ?? 1;
} finally {
  await rm(outputDirectory, { recursive: true, force: true });
}

```

### `apps/extension/src/messages.ts`

```ts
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

```

### `apps/extension/src/content.ts`

```ts
import { ExtensionEventBroker, type ExtensionTransport } from "./event-broker.js";
import { ExtensionLifecycleController } from "./lifecycle-controller.js";
import { LeetCodeAdapter } from "./platform/leetcode-adapter.js";
import { RouteMonitor } from "./platform/route-monitor.js";
import { MentorPanel } from "./ui/mentor-panel.js";
import type { ExtensionMessage, ExtensionMessageResponse } from "./messages.js";

const CONTENT_CONTROLLER_KEY = "__adaptiveAiMentorContentControllerV3";
type ContentWindow = Window & { [CONTENT_CONTROLLER_KEY]?: ExtensionLifecycleController };

const transport: ExtensionTransport = {
  send: (message: ExtensionMessage): Promise<ExtensionMessageResponse> => chrome.runtime.sendMessage(message) as Promise<ExtensionMessageResponse>
};

function start(): void {
  const contentWindow = window as ContentWindow;
  contentWindow[CONTENT_CONTROLLER_KEY]?.dispose();
  const adapter = new LeetCodeAdapter(document, location);
  const broker = new ExtensionEventBroker(transport);
  const controller = new ExtensionLifecycleController(
    adapter,
    broker,
    new RouteMonitor(window),
    { create: (actions) => new MentorPanel(document, actions) }
  );
  contentWindow[CONTENT_CONTROLLER_KEY] = controller;
  void controller.start().catch((error: unknown) => {
    console.warn("Adaptive AI Mentor could not initialize.", error);
  });
}

start();

```

### `apps/extension/src/event-broker.ts`

```ts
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

```

### `apps/extension/src/lifecycle-controller.ts`

```ts
import type { GeneratedHint, ProblemContext } from "@adaptive-mentor/contracts";
import { ExtensionEventBroker, type BrokerResult } from "./event-broker.js";
import type { PlatformAdapter, NormalizedObservation } from "./platform/types.js";
import { RouteMonitor } from "./platform/route-monitor.js";
import type { MentorView } from "./ui/mentor-panel.js";

export interface LifecyclePanelFactory {
  create(actions: {
    requestHint(): Promise<void>;
    toggleTracking(): Promise<void>;
    clearLocalData(): Promise<void>;
    acknowledgeHint(hint: GeneratedHint): Promise<void>;
  }): MentorView & { acknowledgePreviousHint?(): Promise<void> };
}

/** Coordinates SPA routing without placing policy, storage, or DOM selectors in one component. */
export class ExtensionLifecycleController {
  #activeProblemKey: string | undefined;
  #adapterActive = false;
  #panel: (MentorView & { acknowledgePreviousHint?(): Promise<void> }) | undefined;
  #disposed = false;
  #transition = Promise.resolve();

  constructor(
    readonly adapter: PlatformAdapter,
    readonly broker: ExtensionEventBroker,
    readonly routeMonitor: RouteMonitor,
    readonly panels: LifecyclePanelFactory
  ) {}

  async start(): Promise<void> {
    const settings = await this.broker.initialize();
    this.#panel ??= this.panels.create({
      requestHint: () => this.requestHint(),
      toggleTracking: () => this.toggleTracking(),
      clearLocalData: () => this.clearLocalData(),
      acknowledgeHint: (hint) => this.broker.acknowledgeHint(hint).then(() => undefined)
    });
    if (!settings.ok) {
      this.#panel.showUnavailable(settings.error);
      return;
    }
    this.routeMonitor.start(() => this.enqueueTransition());
    await this.activateCurrentRoute();
  }

  dispose(): void {
    this.#disposed = true;
    this.routeMonitor.stop();
    this.stopAdapter();
    this.#panel?.dispose();
    this.#panel = undefined;
  }

  private enqueueTransition(): void {
    this.#transition = this.#transition.then(() => this.activateCurrentRoute()).catch((error: unknown) => {
      this.#panel?.showUnavailable(error instanceof Error ? error.message : "Could not update mentor session after navigation.");
    });
  }

  private async activateCurrentRoute(): Promise<void> {
    if (this.#disposed || this.#panel === undefined) return;
    const problem = this.adapter.getProblem();
    const nextKey = problem === undefined ? undefined : `${problem.platform}:${problem.problemSlug}`;
    if (nextKey === this.#activeProblemKey && (nextKey === undefined || this.#adapterActive)) return;

    await this.deactivateCurrentSession();
    if (problem === undefined) {
      this.#panel.showUnavailable("Mentor is available on supported LeetCode problem pages.");
      return;
    }
    if (this.broker.paused) {
      this.#panel.showPaused();
      return;
    }
    const started = await this.broker.start(problem);
    if (!started.ok) {
      this.#panel.showUnavailable(started.error);
      return;
    }
    this.#activeProblemKey = nextKey;
    this.adapter.start((observation) => { void this.handleObservation(observation); });
    this.#adapterActive = true;
    this.#panel.showReady();
  }

  private async deactivateCurrentSession(): Promise<void> {
    this.stopAdapter();
    if (this.#activeProblemKey !== undefined) await this.broker.close("abandoned");
    this.#activeProblemKey = undefined;
  }

  private stopAdapter(): void {
    if (!this.#adapterActive) return;
    this.adapter.stop();
    this.#adapterActive = false;
  }

  private async handleObservation(observation: NormalizedObservation): Promise<void> {
    const result = await this.broker.publish(observation);
    await this.handleBrokerResult(result);
  }

  private async requestHint(): Promise<void> {
    await this.#panel?.acknowledgePreviousHint?.();
    await this.handleBrokerResult(await this.broker.requestManualHint());
  }

  private async handleBrokerResult(result: BrokerResult): Promise<void> {
    if (this.#panel === undefined) return;
    if (!result.ok) {
      if (result.errorCode !== "tracking_paused") this.#panel.showUnavailable(result.error);
      return;
    }
    const hint = result.result?.fallbackHint;
    if (hint === undefined) return;
    this.#panel.showHint(hint);
    await this.broker.recordHintRendered(hint);
  }

  private async toggleTracking(): Promise<void> {
    const nextPaused = !this.broker.paused;
    if (nextPaused) await this.deactivateCurrentSession();
    const result = await this.broker.setPaused(nextPaused);
    if (!result.ok) {
      this.#panel?.showUnavailable(result.error);
      return;
    }
    if (result.settings.paused) this.#panel?.showPaused();
    else await this.activateCurrentRoute();
  }

  private async clearLocalData(): Promise<void> {
    this.stopAdapter();
    const result = await this.broker.clearLocalData();
    this.#activeProblemKey = undefined;
    if (!result.ok) {
      this.#panel?.showUnavailable(result.error);
      return;
    }
    await this.activateCurrentRoute();
  }
}

```

### `apps/extension/src/message-coordinator.ts`

```ts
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

```

### `apps/extension/src/service-worker.ts`

```ts
import { ExtensionMessageCoordinator } from "./message-coordinator.js";
import { failure, type ExtensionMessageResponse } from "./messages.js";
import { ADAPTER_VERSION } from "./platform/types.js";
import { IndexedDbLocalTimelineStore } from "./storage/outbox.js";
import { ChromeTrackingSettingsStore } from "./storage/settings.js";

const coordinator = new ExtensionMessageCoordinator(
  new IndexedDbLocalTimelineStore(),
  new ChromeTrackingSettingsStore(),
  { extensionVersion: chrome.runtime.getManifest().version, adapterVersion: ADAPTER_VERSION }
);

chrome.runtime.onInstalled.addListener(() => {
  console.info("Adaptive AI Mentor installed. Event history is retained locally in bounded IndexedDB storage.");
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse: (response: ExtensionMessageResponse) => void) => {
  void coordinator.handle(message)
    .then(sendResponse)
    .catch((error: unknown) => sendResponse(failure("internal_error", error instanceof Error ? error.message : "Unexpected service-worker failure.")));
  return true;
});

```

### `apps/extension/src/platform/types.ts`

```ts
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

```

### `apps/extension/src/platform/leetcode-adapter.ts`

```ts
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

```

### `apps/extension/src/platform/route-monitor.ts`

```ts
export interface RouteMonitorWindow {
  location: Pick<Location, "href">;
  history: Pick<History, "pushState" | "replaceState">;
  addEventListener(type: string, listener: EventListener): void;
  removeEventListener(type: string, listener: EventListener): void;
}

interface SharedRouteState {
  listeners: Set<() => void>;
  originalPushState: History["pushState"];
  originalReplaceState: History["replaceState"];
  popStateListener: EventListener;
}

const routeStates = new WeakMap<object, SharedRouteState>();

/** Shared patching prevents duplicate listeners when a content script is reinjected. */
export class RouteMonitor {
  #unsubscribe: (() => void) | undefined;

  constructor(readonly window: RouteMonitorWindow) {}

  start(onRouteChange: () => void): void {
    this.stop();
    const state = this.ensureState();
    state.listeners.add(onRouteChange);
    this.#unsubscribe = () => {
      const current = routeStates.get(this.window as object);
      if (current === undefined) return;
      current.listeners.delete(onRouteChange);
      if (current.listeners.size !== 0) return;
      this.window.history.pushState = current.originalPushState;
      this.window.history.replaceState = current.originalReplaceState;
      this.window.removeEventListener("popstate", current.popStateListener);
      routeStates.delete(this.window as object);
    };
  }

  stop(): void {
    this.#unsubscribe?.();
    this.#unsubscribe = undefined;
  }

  private ensureState(): SharedRouteState {
    const existing = routeStates.get(this.window as object);
    if (existing !== undefined) return existing;
    const listeners = new Set<() => void>();
    const emit = (): void => { for (const listener of [...listeners]) listener(); };
    const originalPushState = this.window.history.pushState;
    const originalReplaceState = this.window.history.replaceState;
    this.window.history.pushState = function (...args: Parameters<History["pushState"]>): void {
      originalPushState.apply(this, args);
      emit();
    };
    this.window.history.replaceState = function (...args: Parameters<History["replaceState"]>): void {
      originalReplaceState.apply(this, args);
      emit();
    };
    const popStateListener: EventListener = () => emit();
    this.window.addEventListener("popstate", popStateListener);
    const state = { listeners, originalPushState, originalReplaceState, popStateListener };
    routeStates.set(this.window as object, state);
    return state;
  }
}

```

### `apps/extension/src/storage/outbox.ts`

```ts
import type { GeneratedHint, MentorEvent, MentoringSession, PolicyDecision } from "@adaptive-mentor/contracts";
import type { LocalMentoringTimeline } from "@adaptive-mentor/core";

const DATABASE_NAME = "adaptive-ai-mentor-local-v1";
const DATABASE_VERSION = 1;
const STORE_SESSIONS = "sessions";
const STORE_EVENTS = "events";
const STORE_DECISIONS = "decisions";
const STORE_HINTS = "hints";
const STORE_OUTBOX = "outbox";

export interface LocalStorageLimits {
  maxEvents: number;
  maxEventsPerSession: number;
  maxSolvedSessions: number;
  maxClosedSessions: number;
  maxOutboxAttempts: number;
}

/** Small, explicit limits keep the offline Alpha bounded without pretending to sync. */
export const DEFAULT_LOCAL_STORAGE_LIMITS: LocalStorageLimits = {
  maxEvents: 1_000,
  maxEventsPerSession: 250,
  maxSolvedSessions: 25,
  maxClosedSessions: 25,
  maxOutboxAttempts: 3
};

export interface OutboxEntry {
  eventId: string;
  sessionId: string;
  occurredAt: string;
  retryCount: number;
  status: "pending" | "failed";
  lastAttemptAt?: string;
}

export class ExtensionStorageError extends Error {
  constructor(message: string, readonly causeError?: unknown) {
    super(message);
    this.name = "ExtensionStorageError";
  }
}

export interface LocalTimelineStore {
  loadTimeline(sessionId: string): Promise<LocalMentoringTimeline | undefined>;
  saveTimeline(timeline: LocalMentoringTimeline): Promise<void>;
  clear(): Promise<void>;
  getPendingOutbox(limit: number): Promise<OutboxEntry[]>;
  markOutboxAttempt(eventId: string, occurredAt: string, delivered: boolean): Promise<void>;
  isAvailable(): Promise<boolean>;
}

function cloneTimeline(timeline: LocalMentoringTimeline): LocalMentoringTimeline {
  return {
    storageVersion: 1,
    session: { ...timeline.session, problem: { ...timeline.session.problem } },
    events: timeline.events.map((event) => ({ ...event } as MentorEvent)),
    decisions: timeline.decisions.map((decision) => ({ ...decision, learnerState: { observed: { ...decision.learnerState.observed }, interpretations: { ...decision.learnerState.interpretations } } })),
    hints: timeline.hints.map((hint) => ({ ...hint, content: { ...hint.content, guidance: [...hint.content.guidance] } }))
  };
}

function compareOldest(left: { occurredAt: string }, right: { occurredAt: string }): number {
  return Date.parse(left.occurredAt) - Date.parse(right.occurredAt);
}

function compareSessions(left: MentoringSession, right: MentoringSession): number {
  return Date.parse(left.endedAt ?? left.startedAt) - Date.parse(right.endedAt ?? right.startedAt);
}

function assertLimits(limits: LocalStorageLimits): LocalStorageLimits {
  for (const key of Object.keys(limits) as Array<keyof LocalStorageLimits>) {
    if (!Number.isInteger(limits[key]) || limits[key] < 1) throw new ExtensionStorageError(`Storage limit ${key} must be a positive integer.`);
  }
  return limits;
}

interface TimelineRecords {
  sessions: Map<string, MentoringSession>;
  events: Map<string, MentorEvent>;
  decisions: Map<string, PolicyDecision>;
  hints: Map<string, GeneratedHint>;
  outbox: Map<string, OutboxEntry>;
}

function emptyRecords(): TimelineRecords {
  return { sessions: new Map(), events: new Map(), decisions: new Map(), hints: new Map(), outbox: new Map() };
}

function deleteEventArtifacts(records: TimelineRecords, eventId: string): void {
  records.events.delete(eventId);
  records.outbox.delete(eventId);
  const decision = [...records.decisions.values()].find((entry) => entry.triggeredByEventId === eventId);
  if (decision !== undefined) {
    records.decisions.delete(decision.decisionId);
    for (const hint of [...records.hints.values()]) if (hint.decisionId === decision.decisionId) records.hints.delete(hint.hintId);
  }
}

function deleteSessionRecords(records: TimelineRecords, sessionId: string): void {
  records.sessions.delete(sessionId);
  for (const event of [...records.events.values()]) if (event.sessionId === sessionId) deleteEventArtifacts(records, event.eventId);
  for (const decision of [...records.decisions.values()]) if (decision.sessionId === sessionId) {
    records.decisions.delete(decision.decisionId);
    for (const hint of [...records.hints.values()]) if (hint.decisionId === decision.decisionId) records.hints.delete(hint.hintId);
  }
}

function enforceRetention(records: TimelineRecords, limits: LocalStorageLimits): void {
  for (const status of ["solved", "closed"] as const) {
    const limit = status === "solved" ? limits.maxSolvedSessions : limits.maxClosedSessions;
    const sessions = [...records.sessions.values()].filter((session) => session.status === status).sort(compareSessions);
    for (const session of sessions.slice(0, Math.max(0, sessions.length - limit))) deleteSessionRecords(records, session.sessionId);
  }
  for (const session of records.sessions.values()) {
    const events = [...records.events.values()].filter((event) => event.sessionId === session.sessionId).sort(compareOldest);
    for (const event of events.slice(0, Math.max(0, events.length - limits.maxEventsPerSession))) deleteEventArtifacts(records, event.eventId);
  }
  const allEvents = [...records.events.values()].sort(compareOldest);
  for (const event of allEvents.slice(0, Math.max(0, allEvents.length - limits.maxEvents))) deleteEventArtifacts(records, event.eventId);
}

function writeTimeline(records: TimelineRecords, timeline: LocalMentoringTimeline): void {
  records.sessions.set(timeline.session.sessionId, timeline.session);
  for (const event of timeline.events) {
    records.events.set(event.eventId, event);
    if (!records.outbox.has(event.eventId)) {
      records.outbox.set(event.eventId, { eventId: event.eventId, sessionId: event.sessionId, occurredAt: event.occurredAt, retryCount: 0, status: "pending" });
    }
  }
  for (const decision of timeline.decisions) records.decisions.set(decision.decisionId, decision);
  for (const hint of timeline.hints) records.hints.set(hint.hintId, hint);
}

function timelineFromRecords(records: TimelineRecords, sessionId: string): LocalMentoringTimeline | undefined {
  const session = records.sessions.get(sessionId);
  if (session === undefined) return undefined;
  const events = [...records.events.values()].filter((event) => event.sessionId === sessionId).sort(compareOldest);
  const decisions = [...records.decisions.values()].filter((decision) => decision.sessionId === sessionId);
  const decisionIds = new Set(decisions.map((decision) => decision.decisionId));
  const hints = [...records.hints.values()].filter((hint) => decisionIds.has(hint.decisionId));
  return cloneTimeline({ storageVersion: 1, session, events, decisions, hints });
}

/** Testable in-memory implementation with the same retention/outbox semantics as IndexedDB. */
export class MemoryLocalTimelineStore implements LocalTimelineStore {
  #records = emptyRecords();

  constructor(readonly limits: LocalStorageLimits = DEFAULT_LOCAL_STORAGE_LIMITS, readonly failWrites = false) {
    assertLimits(limits);
  }

  async loadTimeline(sessionId: string): Promise<LocalMentoringTimeline | undefined> {
    return timelineFromRecords(this.#records, sessionId);
  }

  async saveTimeline(timeline: LocalMentoringTimeline): Promise<void> {
    if (this.failWrites) throw new ExtensionStorageError("Local event storage is unavailable.");
    writeTimeline(this.#records, cloneTimeline(timeline));
    enforceRetention(this.#records, this.limits);
  }

  async clear(): Promise<void> {
    if (this.failWrites) throw new ExtensionStorageError("Local event storage is unavailable.");
    this.#records = emptyRecords();
  }

  async getPendingOutbox(limit: number): Promise<OutboxEntry[]> {
    return [...this.#records.outbox.values()].filter((entry) => entry.status === "pending").sort(compareOldest).slice(0, limit).map((entry) => ({ ...entry }));
  }

  async markOutboxAttempt(eventId: string, occurredAt: string, delivered: boolean): Promise<void> {
    if (this.failWrites) throw new ExtensionStorageError("Local event storage is unavailable.");
    const entry = this.#records.outbox.get(eventId);
    if (entry === undefined) return;
    if (delivered) {
      this.#records.outbox.delete(eventId);
      return;
    }
    const retryCount = entry.retryCount + 1;
    this.#records.outbox.set(eventId, {
      ...entry,
      retryCount,
      lastAttemptAt: occurredAt,
      status: retryCount >= this.limits.maxOutboxAttempts ? "failed" : "pending"
    });
  }

  async isAvailable(): Promise<boolean> { return !this.failWrites; }
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

/** Browser implementation: event history is split into IndexedDB object stores, not chrome.storage blobs. */
export class IndexedDbLocalTimelineStore implements LocalTimelineStore {
  #database: Promise<IDBDatabase> | undefined;
  #writes = Promise.resolve();

  constructor(readonly limits: LocalStorageLimits = DEFAULT_LOCAL_STORAGE_LIMITS) {
    assertLimits(limits);
  }

  async loadTimeline(sessionId: string): Promise<LocalMentoringTimeline | undefined> {
    await this.#writes;
    const records = await this.readRecords();
    return timelineFromRecords(records, sessionId);
  }

  async saveTimeline(timeline: LocalMentoringTimeline): Promise<void> {
    return this.enqueueWrite(async () => {
      const records = await this.readRecords();
      writeTimeline(records, cloneTimeline(timeline));
      enforceRetention(records, this.limits);
      await this.replaceRecords(records);
    });
  }

  async clear(): Promise<void> {
    return this.enqueueWrite(async () => {
      const database = await this.open();
      const transaction = database.transaction([STORE_SESSIONS, STORE_EVENTS, STORE_DECISIONS, STORE_HINTS, STORE_OUTBOX], "readwrite");
      for (const storeName of [STORE_SESSIONS, STORE_EVENTS, STORE_DECISIONS, STORE_HINTS, STORE_OUTBOX]) transaction.objectStore(storeName).clear();
      await transactionDone(transaction);
    });
  }

  async getPendingOutbox(limit: number): Promise<OutboxEntry[]> {
    await this.#writes;
    const records = await this.readRecords();
    return [...records.outbox.values()].filter((entry) => entry.status === "pending").sort(compareOldest).slice(0, limit).map((entry) => ({ ...entry }));
  }

  async markOutboxAttempt(eventId: string, occurredAt: string, delivered: boolean): Promise<void> {
    return this.enqueueWrite(async () => {
      const records = await this.readRecords();
      const entry = records.outbox.get(eventId);
      if (entry === undefined) return;
      if (delivered) records.outbox.delete(eventId);
      else {
        const retryCount = entry.retryCount + 1;
        records.outbox.set(eventId, {
          ...entry,
          retryCount,
          lastAttemptAt: occurredAt,
          status: retryCount >= this.limits.maxOutboxAttempts ? "failed" : "pending"
        });
      }
      await this.replaceRecords(records);
    });
  }

  async isAvailable(): Promise<boolean> {
    try {
      await this.open();
      return true;
    } catch {
      return false;
    }
  }

  private enqueueWrite(action: () => Promise<void>): Promise<void> {
    const operation = this.#writes.then(action, action);
    this.#writes = operation.catch(() => undefined);
    return operation;
  }

  private async open(): Promise<IDBDatabase> {
    if (this.#database !== undefined) return this.#database;
    if (typeof indexedDB === "undefined") throw new ExtensionStorageError("IndexedDB is unavailable in this browser context.");
    this.#database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(STORE_SESSIONS)) database.createObjectStore(STORE_SESSIONS, { keyPath: "sessionId" });
        if (!database.objectStoreNames.contains(STORE_EVENTS)) database.createObjectStore(STORE_EVENTS, { keyPath: "eventId" });
        if (!database.objectStoreNames.contains(STORE_DECISIONS)) database.createObjectStore(STORE_DECISIONS, { keyPath: "decisionId" });
        if (!database.objectStoreNames.contains(STORE_HINTS)) database.createObjectStore(STORE_HINTS, { keyPath: "hintId" });
        if (!database.objectStoreNames.contains(STORE_OUTBOX)) database.createObjectStore(STORE_OUTBOX, { keyPath: "eventId" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new ExtensionStorageError("Could not open local mentor storage.", request.error));
    });
    return this.#database;
  }

  private async readRecords(): Promise<TimelineRecords> {
    try {
      const database = await this.open();
      const transaction = database.transaction([STORE_SESSIONS, STORE_EVENTS, STORE_DECISIONS, STORE_HINTS, STORE_OUTBOX], "readonly");
      const sessions = requestResult(transaction.objectStore(STORE_SESSIONS).getAll() as IDBRequest<MentoringSession[]>);
      const events = requestResult(transaction.objectStore(STORE_EVENTS).getAll() as IDBRequest<MentorEvent[]>);
      const decisions = requestResult(transaction.objectStore(STORE_DECISIONS).getAll() as IDBRequest<PolicyDecision[]>);
      const hints = requestResult(transaction.objectStore(STORE_HINTS).getAll() as IDBRequest<GeneratedHint[]>);
      const outbox = requestResult(transaction.objectStore(STORE_OUTBOX).getAll() as IDBRequest<OutboxEntry[]>);
      const [sessionValues, eventValues, decisionValues, hintValues, outboxValues] = await Promise.all([sessions, events, decisions, hints, outbox]);
      await transactionDone(transaction);
      return {
        sessions: new Map(sessionValues.map((entry) => [entry.sessionId, entry])),
        events: new Map(eventValues.map((entry) => [entry.eventId, entry])),
        decisions: new Map(decisionValues.map((entry) => [entry.decisionId, entry])),
        hints: new Map(hintValues.map((entry) => [entry.hintId, entry])),
        outbox: new Map(outboxValues.map((entry) => [entry.eventId, entry]))
      };
    } catch (error) {
      if (error instanceof ExtensionStorageError) throw error;
      throw new ExtensionStorageError("Could not read local mentor storage.", error);
    }
  }

  private async replaceRecords(records: TimelineRecords): Promise<void> {
    try {
      const database = await this.open();
      const transaction = database.transaction([STORE_SESSIONS, STORE_EVENTS, STORE_DECISIONS, STORE_HINTS, STORE_OUTBOX], "readwrite");
      const entries: Array<[string, Iterable<unknown>]> = [
        [STORE_SESSIONS, records.sessions.values()],
        [STORE_EVENTS, records.events.values()],
        [STORE_DECISIONS, records.decisions.values()],
        [STORE_HINTS, records.hints.values()],
        [STORE_OUTBOX, records.outbox.values()]
      ];
      for (const [storeName, values] of entries) {
        const store = transaction.objectStore(storeName);
        store.clear();
        for (const value of values) store.put(value);
      }
      await transactionDone(transaction);
    } catch (error) {
      if (error instanceof ExtensionStorageError) throw error;
      throw new ExtensionStorageError("Could not write local mentor storage.", error);
    }
  }
}

```

### `apps/extension/src/storage/settings.ts`

```ts
import type { TrackingSettings } from "../messages.js";

const SETTINGS_KEY = "adaptive-ai-mentor.settings.v1";

export interface TrackingSettingsStore {
  get(): Promise<TrackingSettings>;
  set(paused: boolean): Promise<TrackingSettings>;
  clear(): Promise<TrackingSettings>;
}

const DEFAULT_SETTINGS: TrackingSettings = { paused: false };

function parseSettings(value: unknown): TrackingSettings {
  if (typeof value !== "object" || value === null || Array.isArray(value) || (value as { paused?: unknown }).paused === undefined) return DEFAULT_SETTINGS;
  return { paused: (value as { paused?: unknown }).paused === true };
}

/** chrome.storage.local holds this small setting only; event history belongs in IndexedDB. */
export class ChromeTrackingSettingsStore implements TrackingSettingsStore {
  async get(): Promise<TrackingSettings> {
    const stored = await chrome.storage.local.get(SETTINGS_KEY);
    return parseSettings(stored[SETTINGS_KEY]);
  }

  async set(paused: boolean): Promise<TrackingSettings> {
    const settings = { paused };
    await chrome.storage.local.set({ [SETTINGS_KEY]: settings });
    return settings;
  }

  async clear(): Promise<TrackingSettings> {
    await chrome.storage.local.remove(SETTINGS_KEY);
    return DEFAULT_SETTINGS;
  }
}

export class MemoryTrackingSettingsStore implements TrackingSettingsStore {
  #settings: TrackingSettings;

  constructor(initial: TrackingSettings = DEFAULT_SETTINGS, readonly fail = false) {
    this.#settings = { ...initial };
  }

  async get(): Promise<TrackingSettings> {
    if (this.fail) throw new Error("Settings storage is unavailable.");
    return { ...this.#settings };
  }

  async set(paused: boolean): Promise<TrackingSettings> {
    if (this.fail) throw new Error("Settings storage is unavailable.");
    this.#settings = { paused };
    return { ...this.#settings };
  }

  async clear(): Promise<TrackingSettings> {
    if (this.fail) throw new Error("Settings storage is unavailable.");
    this.#settings = { ...DEFAULT_SETTINGS };
    return { ...this.#settings };
  }
}

```

### `apps/extension/src/ui/mentor-panel.ts`

```ts
import type { GeneratedHint } from "@adaptive-mentor/contracts";

const PANEL_ID = "adaptive-ai-mentor-root";

export interface MentorPanelActions {
  requestHint(): Promise<void>;
  toggleTracking(): Promise<void>;
  clearLocalData(): Promise<void>;
  acknowledgeHint(hint: GeneratedHint): Promise<void>;
}

export interface MentorView {
  showReady(): void;
  showPaused(): void;
  showUnavailable(message: string): void;
  showHint(hint: GeneratedHint): void;
  dispose(): void;
}

/** Shadow-DOM UI with explicit ready, loading, paused, unavailable, and hint states. */
export class MentorPanel implements MentorView {
  #host: HTMLElement;
  #body: HTMLElement;
  #hintButton: HTMLButtonElement;
  #trackingButton: HTMLButtonElement;
  #clearButton: HTMLButtonElement;
  #lastHint: GeneratedHint | undefined;
  #paused = false;

  constructor(readonly document: Document, readonly actions: MentorPanelActions) {
    document.getElementById(PANEL_ID)?.remove();
    this.#host = document.createElement("aside");
    this.#host.id = PANEL_ID;
    const shadow = this.#host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        .panel { position: fixed; right: 20px; bottom: 20px; z-index: 2147483647; width: 300px; box-sizing: border-box; padding: 16px; border: 1px solid #26364f; border-radius: 12px; background: #111827; box-shadow: 0 14px 36px rgba(0,0,0,.35); color: #f8fafc; font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
        .eyebrow { margin: 0 0 6px; color: #93c5fd; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
        h2 { margin: 0; font-size: 16px; } p { margin: 8px 0 0; color: #cbd5e1; font-size: 13px; line-height: 1.45; }
        button { width: 100%; margin-top: 8px; padding: 9px 12px; border: 0; border-radius: 8px; background: #2563eb; color: white; cursor: pointer; font: inherit; font-weight: 700; } .quiet { background: #334155; } button:disabled { opacity: .65; cursor: wait; }
        ul { margin: 8px 0 0; padding-left: 20px; color: #dbeafe; font-size: 13px; line-height: 1.45; }
      </style>
      <section class="panel" aria-live="polite"><p class="eyebrow">Adaptive AI Mentor</p><h2>Stay in the driverâ€™s seat</h2><p data-body>Iâ€™ll only nudge when you ask or when a session indicates you may be stuck.</p><button data-hint type="button" aria-label="Ask the mentor for a small hint">Ask for a small nudge</button><button data-tracking class="quiet" type="button" aria-label="Pause local mentor tracking">Pause tracking</button><button data-clear class="quiet" type="button" aria-label="Clear local mentor data">Clear local data</button></section>`;
    this.#body = shadow.querySelector<HTMLElement>("[data-body]")!;
    this.#hintButton = shadow.querySelector<HTMLButtonElement>("[data-hint]")!;
    this.#trackingButton = shadow.querySelector<HTMLButtonElement>("[data-tracking]")!;
    this.#clearButton = shadow.querySelector<HTMLButtonElement>("[data-clear]")!;
    this.#hintButton.addEventListener("click", () => void this.withBusy(this.#hintButton, "Thinking about the next small stepâ€¦", () => this.actions.requestHint()));
    this.#trackingButton.addEventListener("click", () => void this.withBusy(this.#trackingButton, "Updating trackingâ€¦", () => this.actions.toggleTracking()));
    this.#clearButton.addEventListener("click", () => void this.withBusy(this.#clearButton, "Clearing local dataâ€¦", () => this.actions.clearLocalData()));
    document.documentElement.append(this.#host);
  }

  showReady(): void {
    this.#paused = false;
    this.#hintButton.disabled = false;
    this.#hintButton.textContent = "Ask for a small nudge";
    this.#trackingButton.textContent = "Pause tracking";
    this.#trackingButton.setAttribute("aria-label", "Pause local mentor tracking");
    this.#body.textContent = "Iâ€™ll only nudge when you ask or when a session indicates you may be stuck.";
  }

  showPaused(): void {
    this.#paused = true;
    this.#hintButton.disabled = true;
    this.#trackingButton.textContent = "Resume tracking";
    this.#trackingButton.setAttribute("aria-label", "Resume local mentor tracking");
    this.#body.textContent = "Tracking is paused. No new behavioural events are being captured.";
  }

  showUnavailable(message: string): void {
    this.#hintButton.disabled = true;
    this.#body.textContent = message;
  }

  showHint(hint: GeneratedHint): void {
    this.#lastHint = hint;
    this.#body.replaceChildren();
    const title = this.document.createElement("strong");
    title.textContent = hint.content.title;
    const list = this.document.createElement("ul");
    for (const item of hint.content.guidance) {
      const entry = this.document.createElement("li");
      entry.textContent = item;
      list.append(entry);
    }
    const question = this.document.createElement("p");
    question.textContent = hint.content.reflectionQuestion;
    this.#body.append(title, list, question);
    this.#hintButton.disabled = false;
    this.#hintButton.textContent = "Ask for another small nudge";
  }

  async acknowledgePreviousHint(): Promise<void> {
    if (this.#lastHint === undefined) return;
    const hint = this.#lastHint;
    this.#lastHint = undefined;
    await this.actions.acknowledgeHint(hint);
  }

  dispose(): void {
    this.#host.remove();
  }

  private async withBusy(button: HTMLButtonElement, label: string, action: () => Promise<void>): Promise<void> {
    const original = button.textContent;
    button.disabled = true;
    button.textContent = label;
    try {
      await action();
    } catch (error) {
      this.showUnavailable(error instanceof Error ? error.message : "The mentor is temporarily unavailable.");
    } finally {
      if (!button.isConnected) return;
      button.disabled = this.#paused && button === this.#hintButton;
      if (button.textContent === label) button.textContent = original;
    }
  }
}

```

### `apps/extension/test/fixtures.ts`

```ts
export const leetCodeFixtures = {
  normalProblem: {
    url: "https://leetcode.com/problems/two-sum/",
    selectors: {
      "[data-cy='question-title']": "1. Two Sum",
      "[data-difficulty]": "Easy",
      "[data-cy='code-editor'] .monaco-editor": "",
      "#app": ""
    }
  },
  afterSpaNavigation: {
    url: "https://leetcode.com/problems/add-two-numbers/",
    selectors: {
      "h1": "2. Add Two Numbers",
      "#app": ""
    }
  },
  changedResultContainer: {
    selector: "[data-cy='result-container']",
    text: "Runtime Error"
  },
  missingMetadata: {
    url: "https://leetcode.com/problems/valid-parentheses/",
    selectors: { "#app": "" }
  },
  changedButtonLabel: {
    text: "Run",
    ariaLabel: ""
  }
} as const;

```

### `apps/extension/test/leetcode-adapter.test.ts`

```ts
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

```

### `apps/extension/test/broker-and-lifecycle.test.ts`

```ts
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

```

### `apps/extension/test/storage-and-messages.test.ts`

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { ExtensionMessageCoordinator } from "../src/message-coordinator.js";
import { MemoryLocalTimelineStore } from "../src/storage/outbox.js";
import { MemoryTrackingSettingsStore } from "../src/storage/settings.js";

const start = "2026-08-15T09:00:00.000Z";
const problem = { platform: "leetcode", problemSlug: "two-sum" };

function coordinator(store = new MemoryLocalTimelineStore()) {
  return new ExtensionMessageCoordinator(store, new MemoryTrackingSettingsStore(), { extensionVersion: "0.1.0", adapterVersion: "test-adapter" });
}

test("worker coordinator persists events across a simulated worker restart and deduplicates them", async () => {
  const store = new MemoryLocalTimelineStore();
  const firstWorker = coordinator(store);
  const started = await firstWorker.handle({ kind: "start_session", problem, occurredAt: start });
  assert.equal(started.ok, true);
  if (!started.ok) return;
  const event = { schemaVersion: 2, eventId: "manual-1", eventType: "manual_hint_requested", occurredAt: "2026-08-15T09:01:00.000Z", payload: { userInitiated: true } };
  const first = await firstWorker.handle({ kind: "record_event", sessionId: started.sessionId, event });
  assert.equal(first.ok, true);
  const restartedWorker = coordinator(store);
  const duplicate = await restartedWorker.handle({ kind: "record_event", sessionId: started.sessionId, event });
  assert.equal(duplicate.ok, true);
  if (duplicate.ok && "duplicate" in duplicate) assert.equal(duplicate.duplicate, true);
  const restored = await store.loadTimeline(started.sessionId);
  assert.equal(restored?.events.length, 2);
  assert.equal(restored?.hints.length, 1);
});

test("coordinator handles malformed, unknown, stale, invalid, and paused messages explicitly", async () => {
  const worker = coordinator();
  const unknown = await worker.handle({ kind: "unexpected" });
  assert.equal(unknown.ok, false);
  if (!unknown.ok) assert.equal(unknown.errorCode, "unsupported_message");
  const stale = await worker.handle({ kind: "record_event", sessionId: "missing", event: {} });
  assert.equal(stale.ok, false);
  if (!stale.ok) assert.equal(stale.errorCode, "stale_session");
  const badStart = await worker.handle({ kind: "start_session", problem, occurredAt: "bad" });
  assert.equal(badStart.ok, false);
  if (!badStart.ok) assert.equal(badStart.errorCode, "malformed_message");
  const validStart = await worker.handle({ kind: "start_session", problem, occurredAt: start });
  if (!validStart.ok) throw new Error("Could not create session for invalid event test.");
  const invalidEvent = await worker.handle({ kind: "record_event", sessionId: validStart.sessionId, event: { schemaVersion: 2, eventId: "source-1", eventType: "code_change_summary", occurredAt: "2026-08-15T09:01:00.000Z", payload: { meaningful: true, burst: true, disguisedSource: "class Solution {}" } } });
  assert.equal(invalidEvent.ok, false);
  if (!invalidEvent.ok) assert.equal(invalidEvent.errorCode, "invalid_event");
  await worker.handle({ kind: "set_tracking_paused", paused: true });
  const paused = await worker.handle({ kind: "start_session", problem, occurredAt: start });
  assert.equal(paused.ok, false);
  if (!paused.ok) assert.equal(paused.errorCode, "tracking_paused");
});

test("storage has bounded event retention, outbox retries, and an explicit failure response", async () => {
  const store = new MemoryLocalTimelineStore({ maxEvents: 2, maxEventsPerSession: 2, maxSolvedSessions: 1, maxClosedSessions: 1, maxOutboxAttempts: 2 });
  const worker = coordinator(store);
  const started = await worker.handle({ kind: "start_session", problem, occurredAt: start });
  if (!started.ok) throw new Error("Could not start test session.");
  for (const [index, eventId] of ["run-1", "run-2", "run-3"].entries()) {
    await worker.handle({ kind: "record_event", sessionId: started.sessionId, event: { schemaVersion: 2, eventId, eventType: "run_attempt", occurredAt: `2026-08-15T09:0${index + 1}:00.000Z` } });
  }
  const retained = await store.loadTimeline(started.sessionId);
  assert.equal(retained?.events.length, 2);
  const outbox = await store.getPendingOutbox(10);
  assert.equal(outbox.length, 2);
  await store.markOutboxAttempt(outbox[0]!.eventId, "2026-08-15T09:10:00.000Z", false);
  await store.markOutboxAttempt(outbox[0]!.eventId, "2026-08-15T09:11:00.000Z", false);
  assert.equal((await store.getPendingOutbox(10)).some((entry) => entry.eventId === outbox[0]!.eventId), false);

  const failingWorker = coordinator(new MemoryLocalTimelineStore(undefined, true));
  const failure = await failingWorker.handle({ kind: "start_session", problem, occurredAt: start });
  assert.equal(failure.ok, false);
  if (!failure.ok) assert.equal(failure.errorCode, "storage_failure");
});

```

