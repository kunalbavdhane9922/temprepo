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
