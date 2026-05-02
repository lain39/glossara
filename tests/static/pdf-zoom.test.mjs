import assert from "node:assert/strict";
import { PDF_ZOOM_LEVELS, normalizeZoom } from "../../src/viewer/pdf-zoom.js";

assert.equal(PDF_ZOOM_LEVELS.includes(0.75), true);
assert.equal(PDF_ZOOM_LEVELS.includes(1.25), true);
assert.equal(PDF_ZOOM_LEVELS.includes(1.75), true);

assert.equal(normalizeZoom(0.75), 0.75);
assert.equal(normalizeZoom(1.25), 1.25);
assert.equal(normalizeZoom(1.75), 1.75);
assert.equal(normalizeZoom("bad"), 1);
assert.equal(normalizeZoom(1.23), 1.25);

console.log("pdf zoom ok");
