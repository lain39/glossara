import assert from "node:assert/strict";
import { getPdfTitle } from "../../src/viewer/pdf-url.js";

assert.equal(getPdfTitle("https://example.com/files/paper.pdf"), "paper.pdf");
assert.equal(getPdfTitle("https://example.com/files/My%20Paper.pdf?download=1"), "My Paper.pdf");
assert.equal(getPdfTitle("https://example.com/"), "PDF");
assert.equal(getPdfTitle("not a url"), "PDF");

console.log("pdf url ok");
