import { CAPTURE_MODES } from "../core/session-model.js";

export function createPdfShortcuts({ settings, getOverlay, sendCommand }) {
  let appendHeld = false;

  function start() {
    if (!settings.pdfShortcutsEnabled) {
      return;
    }
    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("keyup", handleKeyUp);
    globalThis.addEventListener("blur", releaseAppend);
  }

  function stop() {
    document.removeEventListener("keydown", handleKeyDown);
    document.removeEventListener("keyup", handleKeyUp);
    globalThis.removeEventListener("blur", releaseAppend);
  }

  function handleKeyDown(event) {
    if (shouldIgnoreEvent(event)) {
      return;
    }
    const key = normalizeShortcutKey(event.key);
    if (key === settings.pdfShortcutAppend) {
      event.preventDefault();
      if (!appendHeld) {
        appendHeld = true;
        sendCommand({ type: "setCaptureMode", mode: CAPTURE_MODES.APPEND });
      }
    } else if (key === settings.pdfShortcutOcr) {
      event.preventDefault();
      sendCommand({ type: getOverlay() ? "runOcrSelection" : "startOcrSelection" });
    } else if (key === settings.pdfShortcutRedoMask) {
      event.preventDefault();
      getOverlay()?.clearMasks();
    } else if (key === settings.pdfShortcutLock) {
      event.preventDefault();
      sendCommand({ type: "toggleLock" });
    } else if (key === settings.pdfShortcutClear) {
      event.preventDefault();
      sendCommand({ type: "clearBuffer" });
    } else if (key === settings.pdfShortcutTranslate) {
      event.preventDefault();
      sendCommand({ type: "translateBuffer" });
    }
  }

  function handleKeyUp(event) {
    if (normalizeShortcutKey(event.key) === settings.pdfShortcutAppend) {
      releaseAppend();
    }
  }

  function releaseAppend() {
    if (!appendHeld) {
      return;
    }
    appendHeld = false;
    sendCommand({ type: "setCaptureMode", mode: CAPTURE_MODES.REPLACE });
  }

  return {
    start,
    stop
  };
}

function shouldIgnoreEvent(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) {
    return true;
  }
  const target = event.target;
  const tagName = target?.tagName?.toLowerCase();
  return Boolean(
    target?.isContentEditable ||
      tagName === "input" ||
      tagName === "textarea" ||
      tagName === "select"
  );
}

export function normalizeShortcutKey(key) {
  const normalized = String(key || "").trim();
  return /^[a-z0-9]$/i.test(normalized) ? normalized.toUpperCase() : "";
}
