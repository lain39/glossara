import assert from "node:assert/strict";
import { createPdfLayout } from "../../src/viewer/pdf-layout.js";

const classes = new Set();
const root = {
  classList: {
    contains: (name) => classes.has(name),
    toggle: (name) => {
      if (classes.has(name)) {
        classes.delete(name);
        return false;
      }
      classes.add(name);
      return true;
    }
  }
};
const viewport = { clientWidth: 920 };

globalThis.getComputedStyle = () => ({
  paddingLeft: "16px",
  paddingRight: "24px"
});

const layout = createPdfLayout({
  root,
  toolbar: {},
  sidebar: {},
  viewport,
  documentElement: {},
  maxPageWidth: 980
});

assert.equal(layout.getAvailablePageWidth(), 880);
assert.equal(layout.isSidebarCollapsed(), false);
assert.equal(layout.toggleSidebar(), true);
assert.equal(layout.isSidebarCollapsed(), true);

viewport.clientWidth = 220;
assert.equal(layout.getAvailablePageWidth(), 320);

console.log("pdf layout ok");
