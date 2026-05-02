import { applyCapturedText } from "./text-buffer.js";
import { CAPTURE_MODES, SESSION_STATUS } from "./session-model.js";

export function runCommand(session, command) {
  if (!session?.pluginOpen) {
    throw new Error("No open session for this tab");
  }

  switch (command?.type) {
    case "setCaptureMode":
      return touch({
        ...session,
        captureMode: command.mode === CAPTURE_MODES.APPEND ? CAPTURE_MODES.APPEND : CAPTURE_MODES.REPLACE
      });
    case "toggleLock":
      return touch({
        ...session,
        sourceLocked: !session.sourceLocked
      });
    case "updateSourceText": {
      const sourceText = String(command.text || "");
      return touch({
        ...session,
        sourceMode: "manual",
        sourceText,
        translationText: "",
        status: sourceText ? SESSION_STATUS.BUFFER_BUILDING : SESSION_STATUS.WAITING_SELECTION,
        error: null
      });
    }
    case "clearBuffer":
      return touch({
        ...session,
        sourceMode: "selection",
        sourceText: "",
        translationText: "",
        status: SESSION_STATUS.WAITING_SELECTION,
        error: null
      });
    case "captureSelection":
      return captureSelection(session, command.text);
    case "translateBuffer":
      return touch({
        ...session,
        translationText: "",
        status: SESSION_STATUS.TRANSLATING,
        error: null
      });
    case "translationDelta":
      return touch({
        ...session,
        translationText: String(command.text || ""),
        status: SESSION_STATUS.TRANSLATING,
        error: null
      });
    case "translationDone":
      return touch({
        ...session,
        translationText: String(command.text || ""),
        status: SESSION_STATUS.DONE,
        error: null
      });
    case "translationError":
      return touch({
        ...session,
        status: SESSION_STATUS.ERROR,
        error: {
          code: command.code || "TRANSLATION_ERROR",
          message: String(command.message || "Translation failed")
        }
      });
    case "startOcrSelection":
      return touch({
        ...session,
        status: SESSION_STATUS.OCR_SELECTING,
        error: null
      });
    case "ocrExtracting":
      return touch({
        ...session,
        status: SESSION_STATUS.OCR_EXTRACTING,
        error: null
      });
    case "clearOcrState":
      return touch({
        ...session,
        status: session.sourceText ? SESSION_STATUS.BUFFER_BUILDING : SESSION_STATUS.WAITING_SELECTION,
        error: null
      });
    case "ocrTextReady": {
      const sourceText = applyCapturedText({
        currentText: session.sourceText,
        capturedText: command.text,
        captureMode: session.captureMode,
        locked: session.sourceLocked
      });
      return touch({
        ...session,
        sourceMode: "ocr",
        sourceText,
        translationText: "",
        status: sourceText ? SESSION_STATUS.BUFFER_BUILDING : SESSION_STATUS.WAITING_SELECTION,
        error: null
      });
    }
    case "ocrError":
      return touch({
        ...session,
        status: SESSION_STATUS.ERROR,
        error: {
          code: command.code || "OCR_ERROR",
          message: String(command.message || "OCR failed")
        }
      });
    default:
      throw new Error(`Unknown command type: ${command?.type || "missing"}`);
  }
}

function captureSelection(session, text) {
  const sourceText = applyCapturedText({
    currentText: session.sourceText,
    capturedText: text,
    captureMode: session.captureMode,
    locked: session.sourceLocked
  });

  return touch({
    ...session,
    sourceMode: "selection",
    sourceText,
    translationText: sourceText === session.sourceText ? session.translationText : "",
    status: sourceText ? SESSION_STATUS.BUFFER_BUILDING : SESSION_STATUS.WAITING_SELECTION,
    error: null
  });
}

function touch(session) {
  return {
    ...session,
    updatedAt: Date.now()
  };
}
