import assert from "node:assert/strict";
import { createPdfNavigation } from "../../src/viewer/pdf-navigation.js";

const calls = [];
const scrollContainer = {
  scrollTop: 120,
  scrollLeft: 30,
  addEventListener() {},
  removeEventListener() {},
  getBoundingClientRect: () => ({ top: 48, left: 12 }),
  scrollTo(options) {
    calls.push(options);
    this.scrollTop = options.top;
    this.scrollLeft = options.left;
  }
};

const page = {
  dataset: { pageNumber: "2" },
  getBoundingClientRect: () => ({ top: 260, left: 72 }),
  scrollIntoView() {
    throw new Error("jumpToPage must not use implicit scrollIntoView");
  }
};

const navigation = createPdfNavigation({
  pageNumberInput: { value: "1", max: "1", addEventListener() {} },
  pageTotalText: { textContent: "" },
  prevPageButton: { disabled: false, addEventListener() {} },
  nextPageButton: { disabled: false, addEventListener() {} },
  scrollContainer
});

navigation.setPages([{}, page], 2);
navigation.jumpToPage(2);

assert.deepEqual(calls, [{ top: 332, left: 30, behavior: "auto" }]);
assert.equal(navigation.getCurrentPage(), 2);

scrollContainer.scrollTop = 120;
scrollContainer.scrollLeft = 30;
navigation.jumpToPageLocation({ pageNumber: 2, offsetTop: 40, offsetLeft: 15 });
assert.deepEqual(calls.at(-1), { top: 372, left: 105, behavior: "auto" });

console.log("pdf navigation ok");
