import assert from "node:assert/strict";
import { getViewerOriginalUrl, isPdfUrl, isViewerUrl } from "../../src/background/pdf-restore.js";

globalThis.chrome = {
  runtime: {
    getURL(path) {
      return `chrome-extension://glossara/${path}`;
    }
  }
};

assert.equal(isPdfUrl("https://example.com/file.pdf"), true);
assert.equal(isPdfUrl("https://example.com/path/File.PDF?download=1"), true);
assert.equal(isPdfUrl("https://example.com/file.txt"), false);
assert.equal(isPdfUrl("chrome-extension://id/src/viewer/viewer.html?file=https%3A%2F%2Fx%2Fa.pdf"), false);
assert.equal(isPdfUrl("not a url"), false);
assert.equal(isViewerUrl("chrome-extension://glossara/src/viewer/viewer.html?file=https%3A%2F%2Fx%2Fa.pdf"), true);
assert.equal(getViewerOriginalUrl("chrome-extension://glossara/src/viewer/viewer.html?file=https%3A%2F%2Fx%2Fa.pdf"), "https://x/a.pdf");
assert.equal(getViewerOriginalUrl("https://example.com/file.pdf"), "");

console.log("pdf restore ok");
