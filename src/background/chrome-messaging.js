import { bootstrapTab, handlePanelClosed, replaceViewerWithUrl } from "./side-panel-lifecycle.js";
import { runCommand } from "../core/commands.js";
import { ocrImage, translateText } from "../core/responses-api.js";
import { loadSettings } from "../core/settings.js";
import { createTranslator } from "../ui/i18n.js";
import { cropVisibleArea } from "../ocr/image-crop.js";
import {
  finishOcrRequest,
  finishTranslationRequest,
  startOcrRequest,
  startTranslationRequest
} from "./request-registry.js";
import { getSession, saveSession } from "./tab-sessions.js";

export function initializeMessageRouter() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    routeMessage(message, sender)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((error) => {
        sendResponse({
          ok: false,
          error: {
            code: error?.code || "UNEXPECTED_ERROR",
            message: error instanceof Error ? error.message : String(error)
          }
        });
      });
    return true;
  });
}

async function routeMessage(message, sender) {
  switch (message?.type) {
    case "session.get":
      return getSession(requireTabId(message.tabId));
    case "command.run":
      return runSessionCommand(requireTabId(message.tabId), message.command);
    case "web.selectionChanged":
      return captureWebSelection(message, sender);
    case "ocr.overlayResult":
      return handleOcrOverlayResult(message, sender);
    case "ocr.cancelled":
      return handleOcrCancelled(sender);
    case "panel.closed":
      return handlePanelClosed(requireTabId(message.tabId));
    case "viewer.replaceWithUrl":
      return replaceViewerWithUrl(requireTabId(message.tabId), requireUrl(message.url));
    default:
      throw new Error(`Unknown message type: ${message?.type || "missing"}`);
  }
}

function requireUrl(url) {
  if (typeof url !== "string" || !url) {
    throw new Error("Missing URL");
  }
  return url;
}

async function handleOcrCancelled(sender) {
  const tabId = requireTabId(sender.tab?.id);
  const session = await getSession(tabId);
  if (!session?.pluginOpen) {
    return null;
  }
  return saveSession(runCommand(session, { type: "clearOcrState" }));
}

async function runSessionCommand(tabId, command) {
  if (command?.type === "bootstrapTab") {
    return bootstrapTab(tabId);
  }
  const session = await getSession(tabId);
  if (command?.type === "translateBuffer") {
    return translateBuffer(tabId, session);
  }
  if (command?.type === "startOcrSelection") {
    return startOcrSelection(tabId, session);
  }
  if (command?.type === "runOcrSelection") {
    return runOcrSelection(tabId, session);
  }
  const nextSession = runCommand(session, command);
  return saveSession(nextSession);
}

async function translateBuffer(tabId, session) {
  let nextSession = await saveSession(runCommand(session, { type: "translateBuffer" }));
  const settings = await loadSettings();
  const controller = startTranslationRequest(tabId);
  let latestText = "";

  try {
    latestText = await translateText({
      settings,
      sourceText: nextSession.sourceText,
      signal: controller.signal,
      onDelta: async (_delta, output) => {
        latestText = output;
        const current = await getSession(tabId);
        if (!current?.pluginOpen) {
          return;
        }
        await saveSession(runCommand(current, { type: "translationDelta", text: output }));
      }
    });
    const current = await getSession(tabId);
    if (!current?.pluginOpen) {
      return null;
    }
    nextSession = await saveSession(runCommand(current, { type: "translationDone", text: latestText }));
  } catch (error) {
    const current = await getSession(tabId);
    if (!current?.pluginOpen) {
      return null;
    }
    nextSession = await saveSession(
      runCommand(current, {
        type: "translationError",
        message: error instanceof Error ? error.message : String(error)
      })
    );
  } finally {
    finishTranslationRequest(tabId, controller);
  }

  return nextSession;
}

async function startOcrSelection(tabId, session) {
  const nextSession = await saveSession(runCommand(session, { type: "startOcrSelection" }));
  if (nextSession.mode === "web") {
    const settings = await loadSettings();
    const t = createTranslator(settings.targetLanguage);
    await chrome.tabs
      .sendMessage(tabId, {
        type: "ocr.start",
        hint: t("ocrHint"),
        labels: ocrOverlayLabels(t)
      })
      .catch(() => null);
  }
  return nextSession;
}

async function runOcrSelection(tabId, session) {
  const selectingSession = await saveSession(runCommand(session, { type: "ocrExtracting" }));
  if (selectingSession.mode === "pdf") {
    return selectingSession;
  }
  const settings = await loadSettings();
  const t = createTranslator(settings.targetLanguage);
  const tab = await chrome.tabs.get(tabId);
  const overlayResponse = await chrome.tabs
    .sendMessage(tabId, {
      type: "ocr.run"
    })
    .catch((error) => ({ ok: false, error: errorMessage(error) }));

  if (!overlayResponse?.ok || !overlayResponse.data) {
    if (overlayResponse?.errorCode === "OCR_AREA_EMPTY" || overlayResponse?.errorCode === "OCR_SELECTION_UNAVAILABLE") {
      return saveSession(runCommand(selectingSession, { type: "clearOcrState" }));
    }
    return saveSession(
      runCommand(selectingSession, {
        type: "ocrError",
        message: ocrOverlayErrorMessage(overlayResponse, t)
      })
    );
  }

  return processOcrCapture(tabId, tab.windowId, overlayResponse.data);
}

async function handleOcrOverlayResult(message, sender) {
  const tabId = requireTabId(message.tabId ?? sender.tab?.id);
  if (Number.isInteger(sender.tab?.id) && sender.tab.id !== tabId) {
    throw new Error("OCR sender tab mismatch");
  }
  const session = await getSession(tabId);
  if (!session?.pluginOpen) {
    return null;
  }
  await saveSession(runCommand(session, { type: "ocrExtracting" }));
  const tab = await chrome.tabs.get(tabId);
  return processOcrCapture(tabId, tab.windowId, message.data);
}

async function processOcrCapture(tabId, windowId, overlayData) {
  const dataUrl = await chrome.tabs.captureVisibleTab(windowId, { format: "png" });
  const imageUrl = await cropVisibleArea({
    dataUrl,
    rect: overlayData.rect,
    masks: overlayData.masks,
    viewport: overlayData.viewport
  });
  const settings = await loadSettings();
  const controller = startOcrRequest(tabId);

  try {
    const text = await ocrImage({
      settings,
      imageUrl,
      signal: controller.signal
    });
    const current = await getSession(tabId);
    if (!current?.pluginOpen) {
      return null;
    }
    return saveSession(runCommand(current, { type: "ocrTextReady", text }));
  } catch (error) {
    const current = await getSession(tabId);
    if (!current?.pluginOpen) {
      return null;
    }
    return saveSession(
      runCommand(current, {
        type: "ocrError",
        message: errorMessage(error)
      })
    );
  } finally {
    finishOcrRequest(tabId, controller);
  }
}

async function captureWebSelection(message, sender) {
  const tabId = requireTabId(sender.tab?.id);
  const session = await getSession(tabId);
  if (!session || session.mode !== "web" || session.sessionId !== message.token) {
    return session;
  }
  const nextSession = runCommand(session, {
    type: "captureSelection",
    text: message.text
  });
  return saveSession(nextSession);
}

function requireTabId(tabId) {
  if (!Number.isInteger(tabId)) {
    throw new Error("tabId must be an integer");
  }
  return tabId;
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function ocrOverlayErrorMessage(response, t) {
  if (response?.errorCode === "OCR_AREA_EMPTY") {
    return t("ocrAreaEmpty");
  }
  if (response?.errorCode === "OCR_SELECTION_UNAVAILABLE") {
    return t("ocrSelectionUnavailable");
  }
  return response?.error || t("ocrSelectionUnavailable");
}

function ocrOverlayLabels(t) {
  return {
    selectRegion: t("selectRegion"),
    maskUnwanted: t("maskUnwanted"),
    redraw: t("redraw"),
    clearMasks: t("clearMasks"),
    cancel: t("cancel"),
    runOcr: t("runOcr")
  };
}
