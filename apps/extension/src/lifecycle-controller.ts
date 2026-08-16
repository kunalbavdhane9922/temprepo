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
