chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "glossara.ping") {
    sendResponse({ ok: true });
    return false;
  }
  if (message?.type === "webSelection.activate") {
    globalThis.GlossaraWebSelection.activate(message.token);
    sendResponse({ ok: true });
    return false;
  }
  if (message?.type === "webSelection.deactivate") {
    globalThis.GlossaraWebSelection.deactivate();
    sendResponse({ ok: true });
    return false;
  }
  if (message?.type === "ocr.start") {
    startOcrOverlay(message.hint, message.labels).then((data) => sendResponse(data));
    return true;
  }
  if (message?.type === "ocr.run") {
    runOcrOverlay().then((data) => sendResponse(data));
    return true;
  }
  return false;
});

let ocrOverlay = null;

async function startOcrOverlay(hint, labels = {}) {
  const { createOcrOverlay } = await import(chrome.runtime.getURL("src/ocr/overlay.js"));
  ocrOverlay?.destroy();
  ocrOverlay = createOcrOverlay({
    hint,
    labels,
    onRun: (data) => {
      ocrOverlay = null;
      chrome.runtime
        .sendMessage({
          type: "ocr.overlayResult",
          data
        })
        .catch(() => {});
    },
    onCancel: () => {
      ocrOverlay = null;
      chrome.runtime.sendMessage({ type: "ocr.cancelled" }).catch(() => {});
    }
  });
  ocrOverlay.start();
  return { ok: true };
}

async function runOcrOverlay() {
  if (!ocrOverlay) {
    return { ok: false, errorCode: "OCR_SELECTION_UNAVAILABLE" };
  }
  const data = ocrOverlay.run({ notify: false });
  ocrOverlay = null;
  return data ? { ok: true, data } : { ok: false, errorCode: "OCR_AREA_EMPTY" };
}
