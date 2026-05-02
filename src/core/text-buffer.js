import { CAPTURE_MODES } from "./session-model.js";

export function applyCapturedText({ currentText, capturedText, captureMode, locked }) {
  if (locked) {
    return currentText;
  }

  const nextText = normalizeCapturedText(capturedText);
  if (!nextText) {
    return currentText;
  }

  if (captureMode === CAPTURE_MODES.APPEND) {
    return `${currentText || ""}${nextText}`;
  }
  return nextText;
}

export function normalizeCapturedText(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}
