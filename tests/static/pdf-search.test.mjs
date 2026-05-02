import assert from "node:assert/strict";
import {
  buildSearchPageRecord,
  createSearchMatcher,
  findMatchesInPage,
  normalizeSearchText
} from "../../src/viewer/pdf-search.js";

assert.equal(normalizeSearchText("  Hello\n PDF\tSearch  "), "hello pdf search");
assert.deepEqual(findMatchesInPage({ pageNumber: 3, pageText: "alpha beta alpha", query: "alpha" }), [
  { pageNumber: 3, index: 0, length: 5 },
  { pageNumber: 3, index: 11, length: 5 }
]);
assert.deepEqual(findMatchesInPage({ pageNumber: 1, pageText: "Alpha", query: "alpha" }), [
  { pageNumber: 1, index: 0, length: 5 }
]);
assert.deepEqual(findMatchesInPage({ pageNumber: 1, pageText: "Alpha", query: "alpha", caseSensitive: true }), []);
assert.deepEqual(findMatchesInPage({ pageNumber: 1, pageText: "A1 A2 B3", query: "A\\d", regex: true }), [
  { pageNumber: 1, index: 0, length: 2 },
  { pageNumber: 1, index: 3, length: 2 }
]);
assert.deepEqual(findMatchesInPage({ pageNumber: 1, pageText: "Alpha", query: "" }), []);
assert.throws(() => createSearchMatcher({ query: "[", regex: true }), SyntaxError);

assert.deepEqual(
  buildSearchPageRecord([{ str: "Hello" }, { str: "PDF" }, { str: "Search" }]),
  {
    text: "Hello PDF Search",
    segments: [
      { itemIndex: 0, start: 0, end: 5 },
      { itemIndex: 1, start: 6, end: 9 },
      { itemIndex: 2, start: 10, end: 16 }
    ]
  }
);

console.log("pdf search ok");
