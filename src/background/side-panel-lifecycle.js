import { createSession } from "../core/session-model.js";
import { buildViewerUrl, getViewerOriginalUrl, isPdfUrl, isViewerUrl, restorePdfTab, restorePdfViewerTab } from "./pdf-restore.js";
import { abortTabRequests } from "./request-registry.js";
import { deleteSession, getCachedSession, getSession, saveSession, setCachedSession } from "./tab-sessions.js";
import { activateWebSelection, deactivateWebSelection } from "./web-selection-bridge.js";

const SIDE_PANEL_PATH = "src/sidepanel/sidepanel.html";
let listenersRegistered = false;

export function registerSidePanelLifecycleListeners() {
  if (listenersRegistered) {
    return;
  }
  listenersRegistered = true;

  chrome.action.onClicked.addListener(handleActionClick);
  if (chrome.sidePanel.onClosed) {
    chrome.sidePanel.onClosed.addListener((info) => {
      if (Number.isInteger(info.tabId)) {
        closePlugin(info.tabId, { closeSidePanel: false }).catch(() => {});
        return;
      }
      if (Number.isInteger(info.windowId)) {
        chrome.tabs
          .query({ active: true, windowId: info.windowId })
          .then(([tab]) => {
            if (Number.isInteger(tab?.id)) {
              closePlugin(tab.id, { closeSidePanel: false, tab }).catch(() => {});
            }
          })
          .catch(() => {});
      }
    });
  }
  chrome.tabs.onCreated.addListener((tab) => {
    if (Number.isInteger(tab.id)) {
      registerTabSidePanel(tab.id).catch(() => {});
    }
  });
  chrome.tabs.onUpdated.addListener((tabId) => {
    registerTabSidePanel(tabId).catch(() => {});
  });
  chrome.tabs.onActivated.addListener(({ tabId }) => {
    registerTabSidePanel(tabId).catch(() => {});
  });
  chrome.tabs.onRemoved.addListener((tabId) => {
    deleteSession(tabId).catch(() => {});
  });
}

export async function initializeSidePanelLifecycle() {
  await chrome.sidePanel.setOptions({
    path: SIDE_PANEL_PATH,
    enabled: false
  });
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });

  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.filter((tab) => Number.isInteger(tab.id)).map((tab) => registerTabSidePanel(tab.id)));
}

export async function registerTabSidePanel(tabId) {
  await chrome.sidePanel.setOptions({
    tabId,
    path: SIDE_PANEL_PATH,
    enabled: true
  });
}

export function handleActionClick(tab) {
  if (!Number.isInteger(tab.id)) {
    return;
  }

  const session = getCachedSession(tab.id);
  if (session?.pluginOpen || isViewerUrl(tab.url || "")) {
    closePlugin(tab.id, { tab }).catch(() => {});
    return;
  }

  openPluginFromAction(tab).catch(() => {});
}

export async function bootstrapTab(tabId) {
  const session = getCachedSession(tabId) || (await getSession(tabId));
  if (session?.pluginOpen) {
    return session;
  }

  const tab = await chrome.tabs.get(tabId);
  if (isViewerUrl(tab.url || "")) {
    return openViewerSession(tab);
  }
  return openPlugin(tab);
}

export async function openPlugin(tab) {
  const tabId = tab.id;
  const originalUrl = tab.url || "";
  const mode = isPdfUrl(originalUrl) ? "pdf" : "web";
  const viewerUrl = mode === "pdf" ? buildViewerUrl({ tabId, originalUrl }) : "";
  const session = await saveSession(createSession({ tabId, mode, originalUrl, viewerUrl }));

  if (mode === "pdf") {
    await chrome.tabs.update(tabId, { url: viewerUrl });
  } else {
    await activateWebSelection(tabId, session.sessionId);
  }

  return session;
}

async function openPluginFromAction(tab) {
  const tabId = tab.id;
  const originalUrl = tab.url || "";
  const mode = isPdfUrl(originalUrl) ? "pdf" : "web";
  const viewerUrl = mode === "pdf" ? buildViewerUrl({ tabId, originalUrl }) : "";
  const session = setCachedSession(createSession({ tabId, mode, originalUrl, viewerUrl }));
  const openPromise = chrome.sidePanel.open({ tabId });
  const persistPromise = saveSession(session);
  let panelOpened = false;

  try {
    await openPromise;
    panelOpened = true;
    await persistPromise;
  } catch (error) {
    await persistPromise.catch(() => {});
    await deleteSession(tabId).catch(() => {});
    if (panelOpened) {
      await closeSidePanelForTab(tabId, tab.windowId).catch(() => {});
    }
    throw error;
  }

  if (mode === "pdf") {
    await chrome.tabs.update(tabId, { url: viewerUrl });
  } else {
    await activateWebSelection(tabId, session.sessionId);
  }
  return session;
}

async function openViewerSession(tab) {
  const tabId = tab.id;
  const viewerUrl = tab.url || "";
  const originalUrl = getViewerOriginalUrl(viewerUrl);
  const session = await saveSession(
    createSession({
      tabId,
      mode: "pdf",
      originalUrl,
      viewerUrl
    })
  );
  return session;
}

export async function closePlugin(tabId, options = {}) {
  const { closeSidePanel = true, tab: providedTab = null } = options;
  const session = await getSession(tabId);
  const tab = providedTab || (await chrome.tabs.get(tabId).catch(() => null));

  if (session) {
    abortTabRequests(tabId);
    await deactivateWebSelection(tabId);
    await deleteSession(tabId);
  }

  if (tab && isViewerUrl(tab.url || "")) {
    await restorePdfViewerTab(tab);
  } else if (session?.mode === "pdf") {
    await restorePdfTab(session);
  }

  if (closeSidePanel) {
    await closeSidePanelForTab(tabId, tab?.windowId).catch(() => {});
  }
  await registerTabSidePanel(tabId).catch(() => {});

  return session ? { ...session, pluginOpen: false } : null;
}

export async function handlePanelClosed(tabId) {
  return closePlugin(tabId, { closeSidePanel: false });
}

export async function replaceViewerWithUrl(tabId, url) {
  const session = await getSession(tabId);
  const tab = await chrome.tabs.get(tabId).catch(() => null);

  if (session) {
    abortTabRequests(tabId);
    await deactivateWebSelection(tabId);
    await deleteSession(tabId);
  }

  await chrome.tabs.update(tabId, { url });
  await closeSidePanelForTab(tabId, tab?.windowId).catch(() => {});
  await registerTabSidePanel(tabId).catch(() => {});

  return session ? { ...session, pluginOpen: false, originalUrl: url, viewerUrl: "" } : null;
}

async function closeSidePanelForTab(tabId, windowId) {
  if (typeof chrome.sidePanel.close !== "function") {
    return;
  }
  try {
    await chrome.sidePanel.close({ tabId });
  } catch (error) {
    if (!Number.isInteger(windowId)) {
      throw error;
    }
    await chrome.sidePanel.close({ windowId });
  }
}
