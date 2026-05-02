export const PDF_LAYOUT_DEFAULTS = Object.freeze({
  minPageWidth: 320,
  maxPageWidth: 980
});

export function createPdfLayout({
  root = document.body,
  toolbar,
  sidebar,
  viewport,
  documentElement,
  minPageWidth = PDF_LAYOUT_DEFAULTS.minPageWidth,
  maxPageWidth = PDF_LAYOUT_DEFAULTS.maxPageWidth
}) {
  requireElement(root, "root");
  requireElement(toolbar, "toolbar");
  requireElement(sidebar, "sidebar");
  requireElement(viewport, "viewport");
  requireElement(documentElement, "documentElement");

  function isSidebarCollapsed() {
    return root.classList.contains("sidebar-collapsed");
  }

  function toggleSidebar() {
    root.classList.toggle("sidebar-collapsed");
    return isSidebarCollapsed();
  }

  function getAvailablePageWidth() {
    const style = globalThis.getComputedStyle?.(viewport);
    const paddingLeft = parseCssPixels(style?.paddingLeft);
    const paddingRight = parseCssPixels(style?.paddingRight);
    const availableWidth = viewport.clientWidth - paddingLeft - paddingRight;
    return clamp(availableWidth, minPageWidth, maxPageWidth);
  }

  return {
    root,
    toolbar,
    sidebar,
    viewport,
    documentElement,
    isSidebarCollapsed,
    toggleSidebar,
    getAvailablePageWidth
  };
}

function requireElement(element, name) {
  if (!element) {
    throw new Error(`Missing PDF layout element: ${name}`);
  }
}

function parseCssPixels(value) {
  const parsed = Number.parseFloat(value || "0");
  return Number.isFinite(parsed) ? parsed : 0;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
