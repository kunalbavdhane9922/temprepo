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
