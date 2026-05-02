const VIEWER_PATH = "src/viewer/viewer.html";

export function isPdfUrl(url) {
  if (!url || url.startsWith("chrome-extension://")) {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.pathname.toLowerCase().endsWith(".pdf");
  } catch {
    return false;
  }
}

export function buildViewerUrl({ tabId, originalUrl }) {
  const viewerUrl = new URL(chrome.runtime.getURL(VIEWER_PATH));
  viewerUrl.searchParams.set("tabId", String(tabId));
  viewerUrl.searchParams.set("file", originalUrl);
  return viewerUrl.href;
}

export function isViewerUrl(url) {
  return typeof url === "string" && url.startsWith(chrome.runtime.getURL(VIEWER_PATH));
}

export function getViewerOriginalUrl(url) {
  if (!isViewerUrl(url)) {
    return "";
  }
  try {
    return new URL(url).searchParams.get("file") || "";
  } catch {
    return "";
  }
}

export async function restorePdfTab(session) {
  if (session?.mode !== "pdf" || !session.originalUrl) {
    return false;
  }
  await chrome.tabs.update(session.tabId, { url: session.originalUrl });
  return true;
}

export async function restorePdfViewerTab(tab) {
  const originalUrl = getViewerOriginalUrl(tab?.url || "");
  if (!Number.isInteger(tab?.id) || !originalUrl) {
    return false;
  }
  await chrome.tabs.update(tab.id, { url: originalUrl });
  return true;
}

export { VIEWER_PATH };
