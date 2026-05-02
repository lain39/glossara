import { resolvePdfDestination } from "./pdf-destination.js";

export async function renderPdfSidebar({
  pdfDocument,
  tabsContainer,
  panelContainer,
  labels,
  formatPageTitle,
  extraViews = [],
  onJumpToPage,
  onJumpToDestination
}) {
  const baseViews = await buildPdfSidebarViews({
    pdfDocument,
    labels,
    formatPageTitle
  });
  let views = mergeSidebarViews(baseViews, extraViews);
  let activeViewId = views[0]?.id || "pages";
  const collapsedItems = new Set();

  function renderActiveView(nextViewId = activeViewId) {
    if (!views.some((view) => view.id === nextViewId)) {
      nextViewId = views[0]?.id || "pages";
    }
    activeViewId = nextViewId;
    renderTabs({
      views,
      activeViewId,
      container: tabsContainer,
      onSelect: renderActiveView
    });
    renderItems({
      items: views.find((view) => view.id === activeViewId)?.items || [],
      container: panelContainer,
      collapsedItems,
      onToggle: (key) => {
        if (collapsedItems.has(key)) {
          collapsedItems.delete(key);
        } else {
          collapsedItems.add(key);
        }
        renderActiveView(activeViewId);
      },
      onJumpToPage,
      onJumpToDestination
    });
  }

  renderActiveView(activeViewId);
  return {
    render: renderActiveView,
    setExtraViews(nextExtraViews = []) {
      views = mergeSidebarViews(baseViews, nextExtraViews);
      renderActiveView(activeViewId);
    },
    getViews: () => views
  };
}

export async function buildPdfSidebarViews({ pdfDocument, labels = {}, formatPageTitle }) {
  const pageTitle = typeof formatPageTitle === "function" ? formatPageTitle : (pageNumber) => `Page ${pageNumber}`;
  const views = [
    {
      id: "pages",
      label: labels.pages || "Pages",
      items: buildPageItems(pdfDocument.numPages, pageTitle)
    }
  ];

  const outline = await pdfDocument.getOutline();
  const outlineItems = outline?.length ? await buildDestTree(pdfDocument, outline, pageTitle) : [];
  if (outlineItems.length > 0) {
    views.push({
      id: "outline",
      label: labels.outline || "Outline",
      items: outlineItems
    });
  }

  const bookmarks = typeof pdfDocument.getBookmarks === "function" ? await pdfDocument.getBookmarks() : [];
  const bookmarkItems = bookmarks?.length ? await buildDestTree(pdfDocument, bookmarks, pageTitle) : [];
  if (bookmarkItems.length > 0) {
    views.push({
      id: "bookmarks",
      label: labels.bookmarks || "Bookmarks",
      items: bookmarkItems
    });
  }

  return views;
}

function mergeSidebarViews(baseViews, extraViews) {
  return [
    ...baseViews,
    ...extraViews.filter((view) => Array.isArray(view.items) && view.items.length > 0)
  ];
}

function renderTabs({ views, activeViewId, container, onSelect }) {
  container.textContent = "";
  for (const view of views) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "pdf-sidebar-tab";
    button.dataset.active = String(view.id === activeViewId);
    button.setAttribute("role", "tab");
    button.setAttribute("aria-selected", String(view.id === activeViewId));
    button.textContent = view.label;
    button.addEventListener("click", () => onSelect(view.id));
    container.append(button);
  }
}

function renderItems({ items, container, collapsedItems, onToggle, onJumpToPage, onJumpToDestination }) {
  container.textContent = "";
  renderItemList({
    items,
    container,
    collapsedItems,
    onToggle,
    onJumpToPage,
    onJumpToDestination
  });
}

function renderItemList({ items, container, collapsedItems, onToggle, onJumpToPage, onJumpToDestination }) {
  for (const item of items) {
    const hasChildren = item.children.length > 0;
    const collapsed = collapsedItems.has(item.key);
    const row = document.createElement("div");
    row.className = "pdf-sidebar-row";
    row.style.paddingLeft = `${Math.max(0, item.depth) * 14}px`;

    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "pdf-sidebar-disclosure";
    toggle.dataset.visible = String(hasChildren);
    toggle.dataset.collapsed = String(collapsed);
    toggle.ariaLabel = collapsed ? "Expand" : "Collapse";
    toggle.textContent = "›";
    if (hasChildren) {
      toggle.addEventListener("click", () => onToggle(item.key));
    }

    const target = document.createElement("button");
    target.type = "button";
    target.className = "pdf-sidebar-item";
    target.textContent = item.title;
    target.disabled = !item.pageNumber;
    if (item.pageNumber) {
      target.addEventListener("click", () => {
        if (item.location && onJumpToPage) {
          onJumpToPage(item.pageNumber, item.location);
        } else if (item.destination && onJumpToDestination) {
          onJumpToDestination(item.destination);
        } else {
          onJumpToPage(item.pageNumber);
        }
      });
    }

    row.append(toggle, target);
    container.append(row);

    if (hasChildren && !collapsed) {
      renderItemList({
        items: item.children,
        container,
        collapsedItems,
        onToggle,
        onJumpToPage,
        onJumpToDestination
      });
    }
  }
}

async function buildDestTree(pdfDocument, entries, formatPageTitle, depth = 0, path = "0") {
  const items = [];
  for (const [index, entry] of entries.entries()) {
    const key = `${path}.${index}`;
    const destination = await resolvePdfDestination(pdfDocument, entry.dest);
    const pageNumber = destination?.pageNumber || null;
    const children = entry.items?.length
      ? await buildDestTree(pdfDocument, entry.items, formatPageTitle, depth + 1, key)
      : [];
    if (pageNumber || children.length > 0) {
      items.push({
        key,
        title: entry.title || (pageNumber ? formatPageTitle(pageNumber) : ""),
        pageNumber,
        destination,
        depth,
        children
      });
    }
  }
  return items;
}

export async function resolvePageNumber(pdfDocument, dest) {
  const destination = await resolvePdfDestination(pdfDocument, dest);
  return destination?.pageNumber || null;
}

function buildPageItems(pageCount, formatPageTitle) {
  return Array.from({ length: pageCount }, (_, index) => ({
    key: `pages.${index + 1}`,
    title: formatPageTitle(index + 1),
    pageNumber: index + 1,
    depth: 0,
    children: []
  }));
}
