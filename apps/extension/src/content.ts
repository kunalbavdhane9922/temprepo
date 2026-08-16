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
