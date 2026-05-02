import { ensureDefaultSettings } from "../core/settings.js";
import { initializeMessageRouter } from "./chrome-messaging.js";
import { initializeSidePanelLifecycle, registerSidePanelLifecycleListeners } from "./side-panel-lifecycle.js";
import { restoreSessionCache } from "./tab-sessions.js";

initializeMessageRouter();
registerSidePanelLifecycleListeners();

const startupReady = initializeExtension();

chrome.runtime.onInstalled.addListener(() => {
  startupReady.catch(() => {});
});

chrome.runtime.onStartup.addListener(() => {
  initializeExtension().catch(() => {});
});

async function initializeExtension() {
  await ensureDefaultSettings();
  await restoreSessionCache();
  await initializeSidePanelLifecycle();
}
