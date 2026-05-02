import { normalizeSession } from "../core/session-model.js";

const SESSION_PREFIX = "tabSession:";
const cache = new Map();

export async function restoreSessionCache() {
  const stored = await chrome.storage.session.get(null);
  cache.clear();
  for (const [key, value] of Object.entries(stored)) {
    if (!key.startsWith(SESSION_PREFIX)) {
      continue;
    }
    const session = normalizeSession(value);
    if (session) {
      cache.set(session.tabId, session);
    }
  }
}

export function getCachedSession(tabId) {
  return cache.get(tabId) || null;
}

export function setCachedSession(session) {
  const normalized = normalizeSession(session);
  if (!normalized) {
    throw new TypeError("Invalid session");
  }
  cache.set(normalized.tabId, normalized);
  return normalized;
}

export async function getSession(tabId) {
  const key = sessionKey(tabId);
  const stored = await chrome.storage.session.get(key);
  const session = normalizeSession(stored[key]);
  if (session) {
    cache.set(tabId, session);
    return session;
  }
  return cache.get(tabId) || null;
}

export async function saveSession(session) {
  const normalized = normalizeSession(session);
  if (!normalized) {
    throw new TypeError("Invalid session");
  }
  cache.set(normalized.tabId, normalized);
  await chrome.storage.session.set({ [sessionKey(normalized.tabId)]: normalized });
  return normalized;
}

export async function deleteSession(tabId) {
  cache.delete(tabId);
  await chrome.storage.session.remove(sessionKey(tabId));
}

export async function listSessions() {
  await restoreSessionCache();
  return [...cache.values()];
}

function sessionKey(tabId) {
  return `${SESSION_PREFIX}${tabId}`;
}
