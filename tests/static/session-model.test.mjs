import assert from "node:assert/strict";
import { CAPTURE_MODES, closeSession, createSession, normalizeSession, SESSION_STATUS } from "../../src/core/session-model.js";

const webSession = createSession({ tabId: 7, mode: "web", sessionId: "fixed" });

assert.equal(webSession.tabId, 7);
assert.equal(webSession.sessionId, "fixed");
assert.equal(webSession.pluginOpen, true);
assert.equal(webSession.mode, "web");
assert.equal(webSession.captureMode, CAPTURE_MODES.REPLACE);
assert.equal(webSession.status, SESSION_STATUS.WAITING_SELECTION);

const closed = closeSession(webSession);
assert.equal(closed.pluginOpen, false);
assert.equal(closed.status, SESSION_STATUS.IDLE);
assert.equal(closed.tabId, webSession.tabId);

const normalized = normalizeSession({
  tabId: 8,
  mode: "pdf",
  pluginOpen: 0,
  captureMode: "unexpected",
  sourceLocked: 1,
  originalUrl: "https://example.com/a.pdf"
});

assert.equal(normalized.mode, "pdf");
assert.equal(normalized.pluginOpen, false);
assert.equal(normalized.captureMode, CAPTURE_MODES.REPLACE);
assert.equal(normalized.sourceLocked, true);
assert.equal(normalized.originalUrl, "https://example.com/a.pdf");
assert.equal(normalizeSession({ mode: "web" }), null);

assert.throws(() => createSession({ tabId: 1, mode: "bad" }), /mode/);

console.log("session model ok");
