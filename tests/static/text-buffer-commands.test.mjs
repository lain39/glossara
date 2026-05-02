import assert from "node:assert/strict";
import { runCommand } from "../../src/core/commands.js";
import { CAPTURE_MODES, createSession, SESSION_STATUS } from "../../src/core/session-model.js";
import { applyCapturedText } from "../../src/core/text-buffer.js";

assert.equal(
  applyCapturedText({
    currentText: "Hello",
    capturedText: " world",
    captureMode: CAPTURE_MODES.APPEND,
    locked: false
  }),
  "Hello world"
);
assert.equal(
  applyCapturedText({
    currentText: "Hello ",
    capturedText: " world",
    captureMode: CAPTURE_MODES.APPEND,
    locked: false
  }),
  "Hello world"
);
assert.equal(
  applyCapturedText({
    currentText: "Hello",
    capturedText: "world",
    captureMode: CAPTURE_MODES.REPLACE,
    locked: false
  }),
  "world"
);
assert.equal(
  applyCapturedText({
    currentText: "Hello",
    capturedText: "world",
    captureMode: CAPTURE_MODES.REPLACE,
    locked: true
  }),
  "Hello"
);

let session = createSession({ tabId: 1, mode: "web", sessionId: "token" });
session = runCommand(session, { type: "captureSelection", text: " first " });
assert.equal(session.sourceText, "first");
assert.equal(session.status, SESSION_STATUS.BUFFER_BUILDING);

session = runCommand(session, { type: "setCaptureMode", mode: CAPTURE_MODES.APPEND });
session = runCommand(session, { type: "captureSelection", text: " second" });
assert.equal(session.sourceText, "first second");

session = runCommand(session, { type: "toggleLock" });
session = runCommand(session, { type: "captureSelection", text: " ignored" });
assert.equal(session.sourceText, "first second");

session = runCommand(session, { type: "updateSourceText", text: "manual" });
assert.equal(session.sourceMode, "manual");
assert.equal(session.sourceText, "manual");

session = runCommand(session, { type: "clearBuffer" });
assert.equal(session.sourceText, "");
assert.equal(session.translationText, "");
assert.equal(session.status, SESSION_STATUS.WAITING_SELECTION);

console.log("text buffer/commands ok");
