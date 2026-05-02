import assert from "node:assert/strict";

globalThis.DOMMatrix ||= class DOMMatrix {};
globalThis.ImageData ||= class ImageData {};
globalThis.Path2D ||= class Path2D {};

const { AnnotationType } = await import("../../src/vendor/pdfjs/pdf.mjs");
const {
  collectNativeCommentItems,
  createPdfCommentIndex,
  isNativeCommentAnnotation
} = await import("../../src/viewer/pdf-comment-index.js");

assert.equal(isNativeCommentAnnotation({ annotationType: AnnotationType.TEXT }), true);
assert.equal(isNativeCommentAnnotation({ annotationType: AnnotationType.FREETEXT, popupRef: "p1" }), true);
assert.equal(isNativeCommentAnnotation({ annotationType: AnnotationType.FREETEXT }), false);
assert.equal(isNativeCommentAnnotation({ annotationType: AnnotationType.POPUP }), false);

const pdfDocument = createFakePdfDocument({
  pages: [
    [
      {
        id: "note",
        annotationType: AnnotationType.TEXT,
        contentsObj: { str: "Native note" },
        rect: [10, 20, 30, 40]
      },
      {
        id: "text-box",
        annotationType: AnnotationType.FREETEXT,
        contentsObj: { str: "Visible text, not a comment" },
        rect: [20, 30, 40, 50]
      },
      {
        id: "freetext-comment",
        annotationType: AnnotationType.FREETEXT,
        popupRef: "popup",
        contents: "FreeText comment",
        rect: [30, 40, 50, 60]
      }
    ],
    [
      {
        id: "popup",
        annotationType: AnnotationType.POPUP,
        contents: "Popup object",
        rect: [0, 0, 10, 10]
      }
    ]
  ]
});

const nativeItems = await collectNativeCommentItems({ pdfDocument });
assert.deepEqual(
  nativeItems.map((item) => [item.key, item.summary]),
  [
    ["native.note", "Native note"],
    ["native.freetext-comment", "FreeText comment"]
  ]
);

const index = createPdfCommentIndex({
  pdfDocument,
  viewer: {
    querySelectorAll() {
      return [];
    },
    querySelector() {
      return null;
    }
  },
  layers: new Map(),
  getScale: () => 2
});

let items = await index.getItems({
  getEditor() {
    return null;
  }
});
assert.deepEqual(
  items.map((item) => [item.key, item.pageNumber, item.location]),
  [
    ["native.note", 1, { offsetTop: 80, offsetLeft: 20 }],
    ["native.freetext-comment", 1, { offsetTop: 120, offsetLeft: 60 }]
  ]
);

pdfDocument.annotationStorage.serializable.map.set("deleted", {
  id: "note",
  pageIndex: 0,
  deleted: true,
  rect: [10, 20, 30, 40]
});
items = await index.getItems({
  getEditor() {
    return null;
  }
});
assert.deepEqual(
  items.map((item) => item.key),
  ["native.freetext-comment"]
);

index.rememberCommentChange(
  {
    id: "new-editor",
    pageIndex: 0
  },
  "Unsaved phantom"
);
items = await index.getItems({
  getEditor() {
    return null;
  }
});
assert.deepEqual(
  items.map((item) => item.key),
  ["native.freetext-comment"]
);

assert.equal(pdfDocument.annotationReadCount, 4);

console.log("pdf comment index ok");

function createFakePdfDocument({ pages }) {
  const document = {
    numPages: pages.length,
    annotationReadCount: 0,
    annotationStorage: {
      serializable: {
        map: new Map()
      }
    },
    async getPage(pageNumber) {
      return {
        getViewport({ scale }) {
          return {
            convertToViewportPoint(x, y) {
              return [x * scale, y * scale];
            }
          };
        },
        async getAnnotations() {
          document.annotationReadCount += 1;
          return pages[pageNumber - 1];
        }
      };
    }
  };
  return document;
}
