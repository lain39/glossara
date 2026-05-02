import { CAPTURE_MODES } from "../core/session-model.js";
import { loadSettings } from "../core/settings.js";
import { ICONS } from "../ui/icons.js";
import { applyDocumentLanguage, createTranslator } from "../ui/i18n.js";

const elements = {
  replaceButton: document.getElementById("replaceButton"),
  appendButton: document.getElementById("appendButton"),
  lockButton: document.getElementById("lockButton"),
  clearButton: document.getElementById("clearButton"),
  ocrButton: document.getElementById("ocrButton"),
  translateButton: document.getElementById("translateButton"),
  sourceLabel: document.getElementById("sourceLabel"),
  sourceMeta: document.getElementById("sourceMeta"),
  sourceInput: document.getElementById("sourceInput"),
  translationLabel: document.getElementById("translationLabel"),
  translationMeta: document.getElementById("translationMeta"),
  translationOutput: document.getElementById("translationOutput"),
  statusText: document.getElementById("statusText")
};

let currentTabId = null;
let currentSession = null;
let t = createTranslator();
let editTimer = 0;
let refreshInterval = 0;

init().catch((error) => {
  setText(elements.statusText, errorMessage(error));
});

globalThis.addEventListener("pagehide", () => {
  clearInterval(refreshInterval);
  if (Number.isInteger(currentTabId)) {
    chrome.runtime.sendMessage({ type: "panel.closed", tabId: currentTabId }).catch(() => {});
  }
});

async function init() {
  const settings = await loadSettings();
  t = createTranslator(settings.targetLanguage);
  applyDocumentLanguage(settings.targetLanguage);
  document.title = t("appName");
  applyLabels();
  bindEvents();
  currentTabId = await getActiveTabId();
  await sendCommand({ type: "bootstrapTab" });
  await refreshBoundSession();
  refreshInterval = setInterval(refreshBoundSession, 700);
}

function applyLabels() {
  setIconButton(elements.replaceButton, ICONS.replace, t("replace"), "replace");
  setIconButton(elements.appendButton, ICONS.append, t("append"), "append");
  setIconButton(elements.lockButton, ICONS.lock, t("lock"), "lock");
  setIconButton(elements.clearButton, ICONS.clear, t("clear"), "clear");
  setText(elements.ocrButton, t("ocr"));
  setText(elements.translateButton, t("translate"));
  setText(elements.sourceLabel, t("source"));
  setText(elements.translationLabel, t("translation"));
}

function bindEvents() {
  elements.replaceButton.addEventListener("click", () => {
    sendCommand({ type: "setCaptureMode", mode: CAPTURE_MODES.REPLACE });
  });
  elements.appendButton.addEventListener("click", () => {
    sendCommand({ type: "setCaptureMode", mode: CAPTURE_MODES.APPEND });
  });
  elements.lockButton.addEventListener("click", () => {
    sendCommand({ type: "toggleLock" });
  });
  elements.clearButton.addEventListener("click", () => {
    sendCommand({ type: "clearBuffer" });
  });
  elements.ocrButton.addEventListener("click", () => {
    if (currentSession?.status === "ocr_selecting") {
      sendCommand({ type: "runOcrSelection" });
    } else {
      sendCommand({ type: "startOcrSelection" });
    }
  });
  elements.translateButton.addEventListener("click", () => {
    sendCommand({ type: "translateBuffer" });
  });
  elements.sourceInput.addEventListener("input", () => {
    clearTimeout(editTimer);
    editTimer = setTimeout(() => {
      sendCommand({ type: "updateSourceText", text: elements.sourceInput.value });
    }, 180);
  });
}

async function refreshBoundSession() {
  if (!Number.isInteger(currentTabId)) {
    renderSession(null);
    return;
  }
  const response = await chrome.runtime.sendMessage({ type: "session.get", tabId: currentTabId }).catch(() => null);
  const session = response?.ok ? response.data : null;
  renderSession(session);
}

async function sendCommand(command) {
  if (!Number.isInteger(currentTabId)) {
    return;
  }
  const response = await chrome.runtime
    .sendMessage({
      type: "command.run",
      tabId: currentTabId,
      command
    })
    .catch((error) => ({ ok: false, error: { message: errorMessage(error) } }));

  if (response?.ok) {
    renderSession(response.data);
  } else {
    setText(elements.statusText, response?.error?.message || "");
  }
}

function renderSession(session) {
  currentSession = session;
  const hasSession = Boolean(session?.pluginOpen);
  const isEditingSource = document.activeElement === elements.sourceInput;

  setDisabled(elements.replaceButton, !hasSession);
  setDisabled(elements.appendButton, !hasSession);
  setDisabled(elements.lockButton, !hasSession);
  setDisabled(elements.clearButton, !hasSession);
  setDisabled(elements.ocrButton, !hasSession || session?.status === "ocr_extracting");
  setDisabled(elements.sourceInput, !hasSession);
  setDisabled(elements.translateButton, !hasSession || !session?.sourceText || session?.status === "translating");

  toggleClass(elements.replaceButton, "is-active", session?.captureMode === CAPTURE_MODES.REPLACE);
  toggleClass(elements.appendButton, "is-active", session?.captureMode === CAPTURE_MODES.APPEND);
  toggleClass(elements.lockButton, "is-locked", Boolean(session?.sourceLocked));
  setIconButton(
    elements.lockButton,
    session?.sourceLocked ? ICONS.lock : ICONS.unlock,
    session?.sourceLocked ? t("unlock") : t("lock"),
    session?.sourceLocked ? "lock" : "unlock"
  );
  setText(elements.ocrButton, ocrButtonText(session));
  setText(elements.translateButton, session?.status === "translating" ? `${t("translate")}...` : t("translate"));

  if (!isEditingSource) {
    setValue(elements.sourceInput, session?.sourceText || "");
  }
  setText(elements.sourceMeta, sourceMetaText(session));
  setText(elements.translationOutput, session?.translationText || "");
  toggleClass(elements.translationOutput, "is-empty", !session?.translationText);
  setText(elements.translationMeta, translationMetaText(session));
  setText(elements.statusText, hasSession ? statusTextForSession(session) : "");
}

function sourceMetaText(session) {
  if (!session?.sourceText) {
    return "";
  }
  return `${session.sourceText.length} ${t("chars")}`;
}

function translationMetaText(session) {
  if (!session?.translationText) {
    return "";
  }
  return `${session.translationText.length} ${t("chars")}`;
}

function statusTextForSession(session) {
  if (session.error?.message) {
    return session.error.message;
  }
  return "";
}

function ocrButtonText(session) {
  if (session?.status === "ocr_selecting") {
    return t("runOcr");
  }
  if (session?.status === "ocr_extracting") {
    return `${t("ocr")}...`;
  }
  return t("ocr");
}

async function getActiveTabId() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return Number.isInteger(tab?.id) ? tab.id : null;
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function setIconButton(button, icon, label, key) {
  if (button.dataset.iconKey !== key) {
    button.innerHTML = icon;
    button.dataset.iconKey = key;
  }
  setAttribute(button, "title", label);
  setAttribute(button, "aria-label", label);
}

function setText(element, text) {
  const nextText = String(text ?? "");
  if (element.textContent !== nextText) {
    element.textContent = nextText;
  }
}

function setValue(element, value) {
  const nextValue = String(value ?? "");
  if (element.value !== nextValue) {
    element.value = nextValue;
  }
}

function setDisabled(element, disabled) {
  const nextDisabled = Boolean(disabled);
  if (element.disabled !== nextDisabled) {
    element.disabled = nextDisabled;
  }
}

function toggleClass(element, className, enabled) {
  const nextEnabled = Boolean(enabled);
  if (element.classList.contains(className) !== nextEnabled) {
    element.classList.toggle(className, nextEnabled);
  }
}

function setAttribute(element, name, value) {
  const nextValue = String(value ?? "");
  if (element.getAttribute(name) !== nextValue) {
    element.setAttribute(name, nextValue);
  }
}
