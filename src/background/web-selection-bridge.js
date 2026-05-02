export async function activateWebSelection(tabId, sessionId) {
  await ensureContentScripts(tabId);
  await chrome.tabs
    .sendMessage(tabId, {
      type: "webSelection.activate",
      token: sessionId
    })
    .catch(() => null);
}

export async function deactivateWebSelection(tabId) {
  await chrome.tabs
    .sendMessage(tabId, {
      type: "webSelection.deactivate"
    })
    .catch(() => null);
}

async function ensureContentScripts(tabId) {
  const ping = await chrome.tabs.sendMessage(tabId, { type: "glossara.ping" }).catch(() => null);
  if (ping?.ok) {
    return;
  }
  await chrome.scripting
    .executeScript({
      target: { tabId },
      files: ["src/content/web-selection.js", "src/content/content.js"]
    })
    .catch(() => null);
}
