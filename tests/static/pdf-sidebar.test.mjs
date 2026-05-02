import assert from "node:assert/strict";
import { buildPdfSidebarViews } from "../../src/viewer/pdf-outline.js";

const pageOnlyViews = await buildPdfSidebarViews({
  pdfDocument: {
    numPages: 2,
    async getOutline() {
      return null;
    }
  },
  labels: {
    pages: "Pages",
    outline: "Outline",
    bookmarks: "Bookmarks"
  },
  formatPageTitle: (pageNumber) => `Page ${pageNumber}`
});

assert.deepEqual(
  pageOnlyViews.map((view) => view.id),
  ["pages"]
);
assert.deepEqual(
  pageOnlyViews[0].items.map((item) => item.title),
  ["Page 1", "Page 2"]
);

const outlineViews = await buildPdfSidebarViews({
  pdfDocument: {
    numPages: 3,
    async getOutline() {
      return [
        {
          title: "Chapter",
          dest: [1],
          items: [{ title: "Section", dest: [2] }]
        }
      ];
    }
  },
  labels: {
    pages: "Pages",
    outline: "Outline",
    bookmarks: "Bookmarks"
  },
  formatPageTitle: (pageNumber) => `Page ${pageNumber}`
});

assert.deepEqual(
  outlineViews.map((view) => view.id),
  ["pages", "outline"]
);
assert.deepEqual(
  outlineViews[1].items.map((item) => [
    item.title,
    item.pageNumber,
    item.depth,
    item.children.map((child) => [child.title, child.pageNumber, child.depth])
  ]),
  [
    ["Chapter", 2, 0, [["Section", 3, 1]]]
  ]
);

console.log("pdf sidebar ok");
