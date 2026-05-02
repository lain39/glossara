import assert from "node:assert/strict";
import { normalizeShortcutKey } from "../../src/viewer/pdf-shortcuts.js";

assert.equal(normalizeShortcutKey("a"), "A");
assert.equal(normalizeShortcutKey("S"), "S");
assert.equal(normalizeShortcutKey("Shift"), "");
assert.equal(normalizeShortcutKey("ArrowLeft"), "");
assert.equal(normalizeShortcutKey(""), "");

console.log("pdf shortcuts ok");
