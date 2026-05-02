import { loadSettings } from "../core/settings.js";
import { createLatestTaskGuard } from "../core/latest-task.js";
import { applyDocumentLanguage, createTranslator } from "../ui/i18n.js";
import { ICONS } from "../ui/icons.js";
import { createOcrOverlay } from "../ocr/overlay.js";
import { createPdfEditor, PDF_EDITOR_TOOLS } from "./pdf-editor.js";
import { createPdfLayout } from "./pdf-layout.js";
import { createPdfNavigation } from "./pdf-navigation.js";
import { renderPdfSidebar } from "./pdf-outline.js";
import { calculateBaseScale, createLazyPdfRenderer, loadPdfDocument } from "./pdf-renderer.js";
import { createPdfSearch } from "./pdf-search.js";
import { createPdfSelectionTracker } from "./pdf-selection.js";
import { createPdfShortcuts } from "./pdf-shortcuts.js";
import { getPdfTitle } from "./pdf-url.js";
import { createPdfZoom } from "./pdf-zoom.js";

const params = new URLSearchParams(location.search);
const tabId = Number(params.get("tabId"));
const fileUrl = params.get("file") || "";
const basePdfTitle = getPdfTitle(fileUrl);

const pdfToolbar = document.getElementById("pdfToolbar");
const pdfTitle = document.getElementById("pdfTitle");
const viewerStatus = document.getElementById("viewerStatus");
const pdfSidebar = document.getElementById("pdfSidebar");
const pdfViewport = document.getElementById("pdfViewport");
const pdfDocumentElement = document.getElementById("pdfDocument");
const pdfSidebarTabs = document.getElementById("pdfSidebarTabs");
const pdfSidebarPanel = document.getElementById("pdfSidebarPanel");
const pageNumberInput = document.getElementById("pageNumberInput");
const pageTotalText = document.getElementById("pageTotalText");
const prevPageButton = document.getElementById("prevPageButton");
const nextPageButton = document.getElementById("nextPageButton");
const zoomOutButton = document.getElementById("zoomOutButton");
const zoomInButton = document.getElementById("zoomInButton");
const zoomSelect = document.getElementById("zoomSelect");
const sidebarToggle = document.getElementById("sidebarToggle");
const pdfSearchPanel = document.getElementById("pdfSearchPanel");
const pdfSearchInput = document.getElementById("pdfSearchInput");
const pdfSearchCount = document.getElementById("pdfSearchCount");
const pdfSearchCaseButton = document.getElementById("pdfSearchCaseButton");
const pdfSearchRegexButton = document.getElementById("pdfSearchRegexButton");
const pdfSearchPreviousButton = document.getElementById("pdfSearchPreviousButton");
const pdfSearchNextButton = document.getElementById("pdfSearchNextButton");
const pdfSearchCloseButton = document.getElementById("pdfSearchCloseButton");
const editorSelectButton = document.getElementById("editorSelectButton");
const editorFreeTextButton = document.getElementById("editorFreeTextButton");
const editorHighlightButton = document.getElementById("editorHighlightButton");
const editorInkButton = document.getElementById("editorInkButton");
const editorCommentButton = document.getElementById("editorCommentButton");
const editorEraserButton = document.getElementById("editorEraserButton");
const editorSaveButton = document.getElementById("editorSaveButton");

let t = createTranslator();
let layout = null;
let zoom = null;
let selectionTracker = null;
let navigation = null;
let pdfRenderer = null;
let pdfSearch = null;
let pdfEditor = null;
let sidebarController = null;
let pdfDocumentRef = null;
let fitScale = 1;
let renderGeneration = 0;
let rendering = false;
let ocrOverlay = null;
let lastOcrStatus = "";
let ocrSyncInterval = 0;
let shortcutController = null;
let resizeTimer = 0;
let selectionTrackerRunning = false;
let titleHasUnsavedChanges = false;
const commentSidebarRefreshGuard = createLatestTaskGuard();

init().catch((error) => {
  setStatus(errorMessage(error));
});

globalThis.addEventListener("pagehide", () => {
  selectionTracker?.stop();
  navigation?.stop();
  pdfRenderer?.destroy();
  pdfSearch?.destroy();
  pdfEditor?.destroy();
  shortcutController?.stop();
  ocrOverlay?.destroy();
  clearInterval(ocrSyncInterval);
  clearTimeout(resizeTimer);
});

globalThis.addEventListener("beforeunload", (event) => {
  if (!pdfEditor?.hasUnsavedChanges()) {
    return;
  }
  event.preventDefault();
  event.returnValue = "";
});

globalThis.addEventListener("keydown", (event) => {
  if (!isSaveShortcut(event)) {
    return;
  }
  event.preventDefault();
  saveEditedPdf().catch((error) => setStatus(t("editorSaveFailed", { message: errorMessage(error) })));
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "ocr.start") {
    startOcrOverlay();
    sendResponse({ ok: true });
    return false;
  }
  if (message?.type === "ocr.run") {
    const data = runOcrOverlay();
    sendResponse(data ? { ok: true, data } : { ok: false, error: t("ocrAreaEmpty") });
    return false;
  }
  return false;
});

async function init() {
  const settings = await loadSettings();
  t = createTranslator(settings.targetLanguage);
  applyDocumentLanguage(settings.targetLanguage);
  applyLabels();

  layout = createPdfLayout({
    root: document.body,
    toolbar: pdfToolbar,
    sidebar: pdfSidebar,
    viewport: pdfViewport,
    documentElement: pdfDocumentElement
  });

  bindSidebarToggle();

  updateDocumentTitle(false);

  if (!Number.isInteger(tabId) || !fileUrl) {
    setStatus(t("missingPdfSource"));
    return;
  }

  pdfDocumentRef = await loadPdfDocument(fileUrl);

  fitScale = await calculateBaseScale({
    pdfDocument: pdfDocumentRef,
    maxPageWidth: layout.getAvailablePageWidth()
  });

  navigation = createPdfNavigation({
    pageNumberInput,
    pageTotalText,
    prevPageButton,
    nextPageButton,
    scrollContainer: layout.viewport,
    onPageChange: (pageNumber) => pdfEditor?.setCurrentPage(pageNumber)
  });
  navigation.start();

  pdfEditor = createPdfEditor({
    pdfDocument: pdfDocumentRef,
    container: layout.viewport,
    viewer: layout.documentElement,
    labels: {
      fontSize: t("editorFontSize"),
      inkThickness: t("editorInkThickness"),
      comment: t("editorComment"),
      commentPlaceholder: t("editorCommentPlaceholder"),
      commentSave: t("editorCommentSave"),
      cancel: t("cancel")
    },
    onModeChange: handleEditorModeChange,
    onUnsavedChange: updateDocumentTitle,
    onCommentsChange: () => refreshCommentSidebar().catch((error) => setStatus(errorMessage(error)))
  });
  bindEditorControls();

  pdfSearch = createPdfSearch({
    pdfDocument: pdfDocumentRef,
    navigation,
    input: pdfSearchInput,
    panel: pdfSearchPanel,
    count: pdfSearchCount,
    caseButton: pdfSearchCaseButton,
    regexButton: pdfSearchRegexButton,
    previousButton: pdfSearchPreviousButton,
    nextButton: pdfSearchNextButton,
    closeButton: pdfSearchCloseButton,
    labels: {
      searching: t("searchingPdf"),
      searchingProgress: ({ page, total }) => t("searchingPdfProgress", { page, total }),
      noResults: t("searchNoResults"),
      invalidRegex: t("searchInvalidRegex")
    },
    onChange: () => pdfRenderer?.refreshSearchHighlights(),
    onRevealCurrent: () => pdfRenderer?.revealCurrentSearchMatch(),
    onStatus: setStatus
  });

  pdfRenderer = createLazyPdfRenderer({
    pdfDocument: pdfDocumentRef,
    container: layout.documentElement,
    scrollContainer: layout.viewport,
    getSearchState: () => pdfSearch?.getSearchState() || null,
    editor: pdfEditor,
    onNavigateToDest: (destination) => navigateToDestination(destination).catch((error) => setStatus(errorMessage(error))),
    onError: (error) => setStatus(errorMessage(error))
  });

  zoom = createPdfZoom({
    select: zoomSelect,
    zoomOutButton,
    zoomInButton,
    onChange: () => {
      renderCurrentZoom({ preservePage: navigation?.getCurrentPage() || 1 }).catch((error) => setStatus(errorMessage(error)));
    }
  });

  bindResizeHandler();
  await renderCurrentZoom({ preservePage: 1 });
  sidebarController = await renderPdfSidebar({
    pdfDocument: pdfDocumentRef,
    tabsContainer: pdfSidebarTabs,
    panelContainer: pdfSidebarPanel,
    labels: {
      pages: t("pageList"),
      outline: t("outline"),
      bookmarks: t("bookmarks"),
      comments: t("comments")
    },
    formatPageTitle: (pageNumber) => t("pageNumber", { page: pageNumber }),
    onJumpToPage: (pageNumber, location = null) => {
      if (location) {
        navigation.jumpToPageLocation(location);
      } else {
        navigation.jumpToPage(pageNumber);
      }
    },
    onJumpToDestination: (destination) => navigateToDestination(destination).catch((error) => setStatus(errorMessage(error)))
  });
  await refreshCommentSidebar();

  selectionTracker = createPdfSelectionTracker({
    tabId,
    onStatus: setStatus
  });
  startSelectionTracker();

  shortcutController = createPdfShortcuts({
    settings,
    getOverlay: () => ocrOverlay,
    sendCommand
  });
  shortcutController.start();

  ocrSyncInterval = setInterval(syncOcrState, 500);

  setStatus("");
}

async function navigateToDestination(destination) {
  const location = await pdfRenderer?.getDestinationLocation(destination);
  if (!location) {
    return;
  }
  navigation.jumpToPageLocation(location);
}

async function refreshCommentSidebar() {
  if (!sidebarController || !pdfEditor) {
    return;
  }
  const refreshToken = commentSidebarRefreshGuard.next();
  const comments = await pdfEditor.getCommentItems();
  if (!commentSidebarRefreshGuard.isCurrent(refreshToken)) {
    return;
  }
  sidebarController.setExtraViews([
    {
      id: "comments",
      label: t("comments"),
      items: comments.map((comment, index) => ({
        key: `comments.${comment.key || index}`,
        title: `${t("pageNumber", { page: comment.pageNumber })} · ${comment.summary}`,
        pageNumber: comment.pageNumber,
        location: {
          pageNumber: comment.pageNumber,
          offsetTop: comment.location?.offsetTop || 0,
          offsetLeft: comment.location?.offsetLeft ?? null
        },
        depth: 0,
        children: []
      }))
    }
  ]);
}

function bindEditorControls() {
  editorSelectButton.addEventListener("click", () => {
    pdfEditor?.setMode(PDF_EDITOR_TOOLS.NONE).catch((error) => setStatus(errorMessage(error)));
  });
  editorFreeTextButton.addEventListener("click", () => {
    pdfEditor?.setMode(PDF_EDITOR_TOOLS.FREETEXT).catch((error) => setStatus(errorMessage(error)));
  });
  editorHighlightButton.addEventListener("click", () => {
    pdfEditor?.setMode(PDF_EDITOR_TOOLS.HIGHLIGHT).catch((error) => setStatus(errorMessage(error)));
  });
  editorInkButton.addEventListener("click", () => {
    pdfEditor?.setMode(PDF_EDITOR_TOOLS.INK).catch((error) => setStatus(errorMessage(error)));
  });
  editorCommentButton.addEventListener("click", () => {
    pdfEditor?.setMode(PDF_EDITOR_TOOLS.COMMENT).catch((error) => setStatus(errorMessage(error)));
  });
  editorEraserButton.addEventListener("click", () => {
    pdfEditor?.setMode(PDF_EDITOR_TOOLS.ERASER).catch((error) => setStatus(errorMessage(error)));
  });
  editorSaveButton.addEventListener("click", () => {
    saveEditedPdf().catch((error) => setStatus(t("editorSaveFailed", { message: errorMessage(error) })));
  });
  updateEditorButtons(PDF_EDITOR_TOOLS.NONE);
}

async function handleEditorModeChange(mode) {
  updateEditorButtons(mode);
  if (mode === PDF_EDITOR_TOOLS.NONE) {
    pdfEditor?.commitOrRemove();
    startSelectionTracker();
    await pdfRenderer?.rerenderVisibleCanvases({ editing: false });
  } else {
    stopSelectionTracker();
    ocrOverlay?.destroy();
    ocrOverlay = null;
    await pdfRenderer?.rerenderVisibleCanvases({ editing: true });
  }
}

function updateEditorButtons(mode) {
  setDatasetValue(editorSelectButton, "active", String(mode === PDF_EDITOR_TOOLS.NONE));
  setDatasetValue(editorFreeTextButton, "active", String(mode === PDF_EDITOR_TOOLS.FREETEXT));
  setDatasetValue(editorHighlightButton, "active", String(mode === PDF_EDITOR_TOOLS.HIGHLIGHT));
  setDatasetValue(editorInkButton, "active", String(mode === PDF_EDITOR_TOOLS.INK));
  setDatasetValue(editorCommentButton, "active", String(mode === PDF_EDITOR_TOOLS.COMMENT));
  setDatasetValue(editorEraserButton, "active", String(mode === PDF_EDITOR_TOOLS.ERASER));
}

async function saveEditedPdf() {
  if (!pdfEditor) {
    return;
  }
  setStatus(t("editorSavingPdf"));
  const data = await pdfEditor.saveDocument();
  const savedFileUrl = await downloadPdfData(data, savedPdfName(getPdfTitle(fileUrl)));
  if (savedFileUrl) {
    pdfEditor.markSaved();
    setStatus(t("editorSavedPdf"));
    await replaceViewerWithSavedFile(savedFileUrl);
  } else {
    setStatus("");
  }
}

async function downloadPdfData(data, filename) {
  const blob = new Blob([data], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  try {
    if (chrome.downloads?.download) {
      const downloadId = await chrome.downloads.download({
        url,
        filename,
        saveAs: true
      });
      const item = await waitForDownloadCompletion(downloadId);
      return item?.filename ? localPathToFileUrl(item.filename) : "";
    }
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    return "";
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}

function waitForDownloadCompletion(downloadId) {
  if (!Number.isInteger(downloadId) || !chrome.downloads?.onChanged) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    let finished = false;
    const timeoutId = setTimeout(() => {
      finish(null);
    }, 5 * 60 * 1000);

    function finish(item) {
      if (finished) {
        return;
      }
      finished = true;
      clearTimeout(timeoutId);
      chrome.downloads.onChanged.removeListener(handleChanged);
      resolve(item);
    }

    async function finishWithDownloadItem() {
      const [item] = await chrome.downloads.search({ id: downloadId });
      finish(item || null);
    }

    function handleChanged(delta) {
      if (delta.id !== downloadId) {
        return;
      }
      if (delta.state?.current === "complete") {
        finishWithDownloadItem().catch(() => finish(null));
      } else if (delta.state?.current === "interrupted") {
        finish(null);
      }
    }

    chrome.downloads.onChanged.addListener(handleChanged);
    chrome.downloads
      .search({ id: downloadId })
      .then(([item]) => {
        if (item?.state === "complete") {
          finish(item);
        } else if (item?.state === "interrupted") {
          finish(null);
        }
      })
      .catch(() => {});
  });
}

async function replaceViewerWithSavedFile(savedFileUrl) {
  await chrome.runtime.sendMessage({
    type: "viewer.replaceWithUrl",
    tabId,
    url: savedFileUrl
  });
}

function localPathToFileUrl(path) {
  const normalized = String(path || "").replace(/\\/g, "/");
  if (/^\/\//.test(normalized)) {
    const [host, ...parts] = normalized.slice(2).split("/");
    return `file://${host}/${parts.map(encodeURIComponent).join("/")}`;
  }
  const driveMatch = normalized.match(/^([a-zA-Z]:)(\/.*)?$/);
  if (driveMatch) {
    const [, drive, rest = ""] = driveMatch;
    const encodedRest = rest.split("/").filter(Boolean).map(encodeURIComponent).join("/");
    return `file:///${drive}${encodedRest ? `/${encodedRest}` : ""}`;
  }
  return `file://${normalized.split("/").map((part) => encodeURIComponent(part)).join("/")}`;
}

function savedPdfName(title) {
  const normalized = String(title || "document.pdf").replace(/\.pdf$/i, "");
  return `${normalized}-edited.pdf`;
}

function startSelectionTracker() {
  if (!selectionTracker || selectionTrackerRunning) {
    return;
  }
  selectionTracker.start();
  selectionTrackerRunning = true;
}

function stopSelectionTracker() {
  if (!selectionTracker || !selectionTrackerRunning) {
    return;
  }
  selectionTracker.stop();
  selectionTrackerRunning = false;
}

function applyLabels() {
  prevPageButton.title = t("previousPage");
  nextPageButton.title = t("nextPage");
  zoomOutButton.title = t("zoomOut");
  zoomInButton.title = t("zoomIn");
  pdfSearchInput.placeholder = t("searchPdf");
  pdfSearchCaseButton.title = t("searchCaseSensitive");
  pdfSearchRegexButton.title = t("searchUseRegex");
  pdfSearchPreviousButton.title = t("searchPrevious");
  pdfSearchNextButton.title = t("searchNext");
  pdfSearchCloseButton.title = t("closeSearch");
  setToolbarIconButton(editorSelectButton, ICONS.select, t("editorSelect"));
  setToolbarIconButton(editorFreeTextButton, ICONS.freeText, t("editorFreeText"));
  setToolbarIconButton(editorHighlightButton, ICONS.highlight, t("editorHighlight"));
  setToolbarIconButton(editorInkButton, ICONS.ink, t("editorInk"));
  setToolbarIconButton(editorCommentButton, ICONS.comment, t("editorComment"));
  setToolbarIconButton(editorEraserButton, ICONS.eraser, t("editorEraser"));
  setToolbarIconButton(editorSaveButton, ICONS.savePdf, t("editorSavePdf"));
}

function setToolbarIconButton(button, icon, label) {
  if (button.dataset.icon !== label) {
    button.innerHTML = icon;
    button.dataset.icon = label;
  }
  setAttribute(button, "title", label);
  setAttribute(button, "aria-label", label);
}

function bindSidebarToggle() {
  sidebarToggle?.addEventListener("click", () => {
    layout.toggleSidebar();
    recalculateFitScale().catch((error) => setStatus(errorMessage(error)));
  });
}

function bindResizeHandler() {
  globalThis.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      recalculateFitScale().catch((error) => setStatus(errorMessage(error)));
    }, 120);
  });
}

async function recalculateFitScale() {
  if (!pdfDocumentRef || rendering) {
    return;
  }
  fitScale = await calculateBaseScale({
    pdfDocument: pdfDocumentRef,
    maxPageWidth: layout.getAvailablePageWidth()
  });
  await renderCurrentZoom({ preservePage: navigation.getCurrentPage() });
}

async function renderCurrentZoom({ preservePage }) {
  if (!pdfDocumentRef) {
    return;
  }

  const generation = ++renderGeneration;
  rendering = true;
  zoom?.setBusy(true);
  try {
    const renderScale = zoom.getRenderScale(fitScale);
    pdfEditor?.setScale(renderScale);
    const result = await pdfRenderer.render({
      scale: renderScale
    });
    if (generation !== renderGeneration) {
      return;
    }
    navigation.setPages(result.pages, result.pageCount);
    navigation.jumpToPage(preservePage);
    await refreshCommentSidebar();
    setStatus("");
  } finally {
    if (generation === renderGeneration) {
      rendering = false;
      zoom?.setBusy(false);
    }
  }
}

function setStatus(message) {
  const nextMessage = String(message ?? "");
  if (viewerStatus.textContent !== nextMessage) {
    viewerStatus.textContent = nextMessage;
  }
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error);
}

function isSaveShortcut(event) {
  return (
    !event.isComposing &&
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    String(event.key || "").toLowerCase() === "s"
  );
}

function updateDocumentTitle(hasUnsavedChanges = titleHasUnsavedChanges) {
  titleHasUnsavedChanges = Boolean(hasUnsavedChanges);
  const title = `${basePdfTitle}${titleHasUnsavedChanges ? " *" : ""}`;
  document.title = title;
  pdfTitle.textContent = title;
}

function setDatasetValue(element, name, value) {
  const nextValue = String(value ?? "");
  if (element.dataset[name] !== nextValue) {
    element.dataset[name] = nextValue;
  }
}

function setAttribute(element, name, value) {
  const nextValue = String(value ?? "");
  if (element.getAttribute(name) !== nextValue) {
    element.setAttribute(name, nextValue);
  }
}

async function sendCommand(command) {
  const response = await chrome.runtime
    .sendMessage({
      type: "command.run",
      tabId,
      command
    })
    .catch((error) => ({ ok: false, error: { message: errorMessage(error) } }));
  if (!response?.ok) {
    setStatus(response?.error?.message || "Command failed");
  }
  return response;
}

function startOcrOverlay() {
  ocrOverlay?.destroy();
  ocrOverlay = createOcrOverlay({
    hint: t("ocrHint"),
    labels: {
      selectRegion: t("selectRegion"),
      maskUnwanted: t("maskUnwanted"),
      redraw: t("redraw"),
      clearMasks: t("clearMasks"),
      cancel: t("cancel"),
      runOcr: t("runOcr")
    },
    onRun: (data) => {
      ocrOverlay = null;
      sendCommand({ type: "ocrExtracting" })
        .then(() =>
          chrome.runtime.sendMessage({
            type: "ocr.overlayResult",
            tabId,
            data
          })
        )
        .catch((error) => setStatus(errorMessage(error)));
    },
    onCancel: () => {
      ocrOverlay = null;
      sendCommand({ type: "clearOcrState" }).catch(() => {});
    }
  });
  ocrOverlay.start();
}

function runOcrOverlay() {
  if (!ocrOverlay) {
    return null;
  }
  const data = ocrOverlay.run({ notify: false });
  ocrOverlay = null;
  return data;
}

async function syncOcrState() {
  const response = await chrome.runtime.sendMessage({ type: "session.get", tabId }).catch(() => null);
  const session = response?.ok ? response.data : null;
  if (!session?.pluginOpen || session.mode !== "pdf") {
    return;
  }
  if (session.status === lastOcrStatus) {
    return;
  }
  lastOcrStatus = session.status;

  if (session.status === "ocr_selecting") {
    startOcrOverlay();
  } else if (session.status === "ocr_extracting") {
    const data = runOcrOverlay();
    if (data) {
      await chrome.runtime.sendMessage({
        type: "ocr.overlayResult",
        tabId,
        data
      });
    } else {
      await sendCommand({ type: "clearOcrState" });
    }
  } else if (ocrOverlay) {
    ocrOverlay.destroy();
    ocrOverlay = null;
  }
}
