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
