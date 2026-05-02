import assert from "node:assert/strict";
import {
  getDestinationOffset,
  resolvePdfDestination,
  resolvePdfDestinationLocation
} from "../../src/viewer/pdf-destination.js";

const viewport = {
  width: 400,
  height: 800,
  convertToViewportPoint(x, y) {
    return [x * 2, 800 - y * 2];
  }
};

assert.deepEqual(getDestinationOffset({ resolvedDest: [0, { name: "XYZ" }, 50, 300, null], viewport }), {
  top: 200,
  left: 100
});
assert.deepEqual(getDestinationOffset({ resolvedDest: [0, { name: "FitH" }, 250], viewport }), {
  top: 300,
  left: null
});
assert.deepEqual(getDestinationOffset({ resolvedDest: [0, { name: "FitR" }, 40, 100, 160, 350], viewport }), {
  top: 100,
  left: 80
});

const pdfDocument = {
  async getDestination(name) {
    assert.equal(name, "chapter");
    return [{ num: 7, gen: 0 }, { name: "XYZ" }, 25, 125, null];
  },
  async getPageIndex(ref) {
    assert.deepEqual(ref, { num: 7, gen: 0 });
    return 2;
  },
  async getPage(pageNumber) {
    assert.equal(pageNumber, 3);
    return {
      getViewport({ scale }) {
        assert.equal(scale, 2);
        return viewport;
      }
    };
  }
};

const destination = await resolvePdfDestination(pdfDocument, "chapter");
assert.equal(destination.pageNumber, 3);
assert.deepEqual(
  await resolvePdfDestinationLocation({
    pdfDocument,
    destination,
    scale: 2
  }),
  {
    pageNumber: 3,
    offsetTop: 550,
    offsetLeft: 50
  }
);

console.log("pdf destination ok");
