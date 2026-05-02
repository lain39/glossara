export const SESSION_STATUS = Object.freeze({
  IDLE: "idle",
  WAITING_SELECTION: "waiting_selection",
  BUFFER_BUILDING: "buffer_building",
  TRANSLATING: "translating",
  OCR_SELECTING: "ocr_selecting",
  OCR_EXTRACTING: "ocr_extracting",
  DONE: "done",
  ERROR: "error"
});

export const CAPTURE_MODES = Object.freeze({
  REPLACE: "replace",
  APPEND: "append"
});

export function createSession({ tabId, mode, originalUrl = "", viewerUrl = "", sessionId = createSessionId() }) {
  if (!Number.isInteger(tabId)) {
    throw new TypeError("tabId must be an integer");
  }
  if (mode !== "web" && mode !== "pdf") {
    throw new TypeError("mode must be web or pdf");
  }

  return {
    tabId,
    sessionId,
    pluginOpen: true,
    mode,
    originalUrl,
    viewerUrl,
    captureMode: CAPTURE_MODES.REPLACE,
    sourceLocked: false,
    sourceMode: "selection",
    sourceText: "",
    sourceLanguage: "",
    translationText: "",
    status: SESSION_STATUS.WAITING_SELECTION,
    error: null,
    createdAt: Date.now(),
    updatedAt: Date.now()
  };
}

export function closeSession(session) {
  return {
    ...session,
    pluginOpen: false,
    status: SESSION_STATUS.IDLE,
    error: null,
    updatedAt: Date.now()
  };
}

export function normalizeSession(input) {
  if (!input || !Number.isInteger(input.tabId)) {
    return null;
  }
  const mode = input.mode === "pdf" ? "pdf" : "web";
  return {
    ...createSession({
      tabId: input.tabId,
      mode,
      originalUrl: String(input.originalUrl || ""),
      viewerUrl: String(input.viewerUrl || ""),
      sessionId: String(input.sessionId || createSessionId())
    }),
    ...input,
    mode,
    pluginOpen: Boolean(input.pluginOpen),
    captureMode: input.captureMode === CAPTURE_MODES.APPEND ? CAPTURE_MODES.APPEND : CAPTURE_MODES.REPLACE,
    sourceLocked: Boolean(input.sourceLocked),
    error: input.error || null
  };
}

function createSessionId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
