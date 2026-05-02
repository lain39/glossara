export function createPdfSelectionTracker({ tabId, onStatus }) {
  let lastText = "";
  let timer = 0;

  function start() {
    document.addEventListener("selectionchange", scheduleCapture, true);
    document.addEventListener("mouseup", scheduleCapture, true);
    document.addEventListener("keyup", scheduleCapture, true);
  }

  function stop() {
    clearTimeout(timer);
    document.removeEventListener("selectionchange", scheduleCapture, true);
    document.removeEventListener("mouseup", scheduleCapture, true);
    document.removeEventListener("keyup", scheduleCapture, true);
  }

  function scheduleCapture() {
    clearTimeout(timer);
    timer = setTimeout(captureIfChanged, 120);
  }

  async function captureIfChanged() {
    const selection = globalThis.getSelection?.();
    const text = String(selection?.toString() || "").replace(/\s+/g, " ").trim();
    if (!text) {
      lastText = "";
      return;
    }
    if (text === lastText || !selectionWithinPdf(selection)) {
      return;
    }
    lastText = text;
    const response = await chrome.runtime
      .sendMessage({
        type: "command.run",
        tabId,
        command: {
          type: "captureSelection",
          text
        }
      })
      .catch((error) => ({ ok: false, error: { message: errorMessage(error) } }));
    if (!response?.ok) {
      onStatus?.(response?.error?.message || "PDF selection failed");
    }
  }

  return { start, stop };
}

function selectionWithinPdf(selection) {
  if (!selection || selection.rangeCount === 0) {
    return false;
  }
  const range = selection.getRangeAt(0);
  const node = range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
    ? range.commonAncestorContainer
    : range.commonAncestorContainer.parentElement;
  return Boolean(node?.closest?.(".textLayer"));
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}
