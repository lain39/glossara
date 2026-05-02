import assert from "node:assert/strict";
import { createPdfEditorEventBus } from "../../src/viewer/pdf-editor-event-bus.js";

const bus = createPdfEditorEventBus();
let calls = 0;
bus.on("ready", () => {
  calls += 1;
}, { once: true });
bus.dispatch("ready");
bus.dispatch("ready");
assert.equal(calls, 1);

const controller = new AbortController();
let abortedCalls = 0;
bus.on("abortable", () => {
  abortedCalls += 1;
}, { signal: controller.signal });
controller.abort();
bus.dispatch("abortable");
assert.equal(abortedCalls, 0);

let underscoredCalls = 0;
const listener = () => {
  underscoredCalls += 1;
};
bus._on("event", listener);
bus.dispatch("event");
bus._off("event", listener);
bus.dispatch("event");
assert.equal(underscoredCalls, 1);

console.log("pdf editor event bus ok");
