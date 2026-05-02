(() => {
  let activeToken = "";
  let lastSentText = "";
  let selectionTimer = 0;

  globalThis.GlossaraWebSelection = {
    activate: activateWebSelection,
    deactivate: deactivateWebSelection
  };

  function activateWebSelection(token) {
    activeToken = String(token || "");
    lastSentText = readSelectionText();
    document.addEventListener("selectionchange", scheduleSelectionCapture);
    document.addEventListener("mouseup", scheduleSelectionCapture);
    document.addEventListener("keyup", scheduleSelectionCapture);
  }

  function deactivateWebSelection() {
    activeToken = "";
    lastSentText = "";
    clearTimeout(selectionTimer);
    document.removeEventListener("selectionchange", scheduleSelectionCapture);
    document.removeEventListener("mouseup", scheduleSelectionCapture);
    document.removeEventListener("keyup", scheduleSelectionCapture);
  }

  function scheduleSelectionCapture() {
    if (!activeToken) {
      return;
    }
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(sendSelectionIfChanged, 120);
  }

  function sendSelectionIfChanged() {
    const text = readSelectionText();
    if (!activeToken || !text || text === lastSentText) {
      return;
    }
    lastSentText = text;
    chrome.runtime
      .sendMessage({
        type: "web.selectionChanged",
        token: activeToken,
        text
      })
      .catch(() => {});
  }

  function readSelectionText() {
    return String(globalThis.getSelection?.()?.toString() || "").replace(/\s+/g, " ").trim();
  }
})();
