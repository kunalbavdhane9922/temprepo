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
