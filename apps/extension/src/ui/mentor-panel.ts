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
      <section class="panel" aria-live="polite"><p class="eyebrow">Adaptive AI Mentor</p><h2>Stay in the driver’s seat</h2><p data-body>I’ll only nudge when you ask or when a session indicates you may be stuck.</p><button data-hint type="button" aria-label="Ask the mentor for a small hint">Ask for a small nudge</button><button data-tracking class="quiet" type="button" aria-label="Pause local mentor tracking">Pause tracking</button><button data-clear class="quiet" type="button" aria-label="Clear local mentor data">Clear local data</button></section>`;
    this.#body = shadow.querySelector<HTMLElement>("[data-body]")!;
    this.#hintButton = shadow.querySelector<HTMLButtonElement>("[data-hint]")!;
    this.#trackingButton = shadow.querySelector<HTMLButtonElement>("[data-tracking]")!;
    this.#clearButton = shadow.querySelector<HTMLButtonElement>("[data-clear]")!;
    this.#hintButton.addEventListener("click", () => void this.withBusy(this.#hintButton, "Thinking about the next small step…", () => this.actions.requestHint()));
    this.#trackingButton.addEventListener("click", () => void this.withBusy(this.#trackingButton, "Updating tracking…", () => this.actions.toggleTracking()));
    this.#clearButton.addEventListener("click", () => void this.withBusy(this.#clearButton, "Clearing local data…", () => this.actions.clearLocalData()));
    document.documentElement.append(this.#host);
  }

  showReady(): void {
    this.#paused = false;
    this.#hintButton.disabled = false;
    this.#hintButton.textContent = "Ask for a small nudge";
    this.#trackingButton.textContent = "Pause tracking";
    this.#trackingButton.setAttribute("aria-label", "Pause local mentor tracking");
    this.#body.textContent = "I’ll only nudge when you ask or when a session indicates you may be stuck.";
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
