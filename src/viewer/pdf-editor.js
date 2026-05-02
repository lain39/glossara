import {
  AnnotationLayer,
  AnnotationEditorLayer,
  AnnotationEditorParamsType,
  AnnotationEditorType,
  AnnotationEditorUIManager,
  AnnotationType,
  DrawLayer,
  PixelsPerInch
} from "../vendor/pdfjs/pdf.mjs";
import { createPdfCommentIndex } from "./pdf-comment-index.js";
import { createPdfEditorDirtyTracker, hasSelectedEditor, isDirtyingEditorKey } from "./pdf-editor-dirty.js";
import { createPdfEditorEventBus } from "./pdf-editor-event-bus.js";
import { createPdfCommentManager } from "./pdf-comment-manager.js";
import { createPdfEditorToolbarEnhancer } from "./pdf-editor-toolbar.js";
import {
  EDITOR_ELEMENT_SELECTOR,
  HIGHLIGHT_COLORS,
  PDF_EDITOR_TOOLS,
  editorToolName,
  isEditingTool,
  pdfModeForTool
} from "./pdf-editor-tools.js";

export { PDF_EDITOR_TOOLS } from "./pdf-editor-tools.js";

export function createPdfEditor({
  pdfDocument,
  container,
  viewer,
  labels = {},
  onModeChange = () => {},
  onUnsavedChange = () => {},
  onCommentsChange = () => {}
}) {
  const eventBus = createPdfEditorEventBus();
  const l10n = createPdfEditorL10n();
  let dirtyTracker = null;
  const commentManager = createPdfCommentManager({
    labels,
    onChange: ({ target, text } = {}) => {
      dirtyTracker?.markUserEdited();
      commentIndex.rememberCommentChange(target, text);
      onCommentsChange();
    }
  });
  const uiManager = new AnnotationEditorUIManager(
    container,
    viewer,
    null,
    null,
    commentManager,
    null,
    eventBus,
    pdfDocument,
    null,
    HIGHLIGHT_COLORS,
    false,
    false,
    false,
    null,
    null,
    true
  );
  const layers = new Map();
  const commentIndex = createPdfCommentIndex({
    pdfDocument,
    viewer,
    layers,
    getScale: () => scale
  });
  let mode = AnnotationEditorType.NONE;
  let scale = 1;
  let currentFreeTextSize = 10;
  let toolbarRefreshFrame = 0;
  let toolbarRefreshPasses = 0;
  let commentsRefreshTimer = 0;
  let escapeCheckTimer = 0;
  let inkFinalizeTimer = 0;
  let inkFinalizeFrame = 0;
  let highlightPointerDownCount = null;
  let eraserAbortController = null;
  let erasedEditorIds = null;
  const rememberedParams = {
    freeTextColor: null,
    freeTextSize: null,
    highlightColor: null,
    inkColor: null,
    inkThickness: null
  };
  const toolbarEnhancer = createPdfEditorToolbarEnhancer({
    root: viewer,
    getCurrentFreeTextSize: () => currentFreeTextSize,
    labelFontSize: labels.fontSize || "Font size",
    labelInkThickness: labels.inkThickness || "Line width",
    setFreeTextSize,
    setInkThickness
  });
  const scheduleToolbarRefresh = () => {
    toolbarRefreshPasses = Math.max(toolbarRefreshPasses, 2);
    if (toolbarRefreshFrame) {
      return;
    }
    const run = () => {
      toolbarRefreshFrame = 0;
      toolbarEnhancer.refresh();
      toolbarRefreshPasses -= 1;
      if (toolbarRefreshPasses > 0) {
        toolbarRefreshFrame = requestAnimationFrame(run);
      }
    };
    toolbarRefreshFrame = requestAnimationFrame(run);
  };
  const scheduleCommentsChange = () => {
    if (commentsRefreshTimer) {
      return;
    }
    commentsRefreshTimer = setTimeout(() => {
      commentsRefreshTimer = 0;
      onCommentsChange();
    }, 0);
  };
  dirtyTracker = createPdfEditorDirtyTracker({
    annotationStorage: pdfDocument.annotationStorage,
    container,
    viewer,
    getMode: () => mode,
    isEditingMode: isEditingTool,
    onChange: onUnsavedChange,
    onCommittedChange: onCommentsChange
  });

  container.addEventListener("scroll", scheduleToolbarRefresh, { passive: true });
  container.addEventListener("input", handleEditorParamInput, true);
  container.addEventListener("click", handleEditorParamClick, true);
  container.addEventListener("pointerdown", handleCommentPointerDown, true);
  container.addEventListener("pointerdown", handleInkPointerDown, true);
  container.addEventListener("pointerdown", handleEraserPointerDown, true);
  container.addEventListener("pointerdown", handleHighlightPointerDown, true);
  container.addEventListener("pointerup", scheduleToolbarRefresh, true);
  container.addEventListener("focusin", scheduleToolbarRefresh, true);
  globalThis.addEventListener("keydown", handleEditorKeyDown, true);
  globalThis.addEventListener("pointerup", handleInkPointerUp, true);
  globalThis.addEventListener("pointerup", handleHighlightPointerUp, true);
  globalThis.addEventListener("resize", scheduleToolbarRefresh);

  eventBus._on("showannotationeditorui", ({ mode: nextMode }) => {
    setMode(nextMode).catch(() => {});
  });
  eventBus._on("switchannotationeditorparams", ({ type, value }) => {
    rememberEditorParams(normalizeEditorParams([[type, value]]));
  });
  eventBus._on("annotationeditorparamschanged", ({ details }) => {
    const params = normalizeEditorParams(details);
    if (Number.isFinite(params.freeTextSize)) {
      currentFreeTextSize = params.freeTextSize;
    }
    rememberEditorParams(params);
    toolbarEnhancer.updateFreeTextSizeControls(params);
  });

  async function setMode(nextMode) {
    if (mode === AnnotationEditorType.INK && nextMode !== AnnotationEditorType.INK) {
      finalizePendingInkDrawing({ selectEditor: false });
    }
    mode = nextMode;
    viewer.dataset.editorTool = editorToolName(nextMode);
    const pdfMode = pdfModeForTool(nextMode);
    await uiManager.updateMode(pdfMode);
    uiManager.commitOrRemove();
    applyRememberedDefaultsForMode(nextMode);
    eventBus.dispatch("annotationeditormodechanged", {
      source: uiManager,
      mode: pdfMode
    });
    await Promise.resolve(onModeChange(nextMode));
  }

  function setScale(nextScale) {
    scale = nextScale;
    commentIndex.setScale(nextScale);
    eventBus.dispatch("scalechanging", {
      source: uiManager,
      scale: scale / PixelsPerInch.PDF_TO_CSS_UNITS
    });
  }

  function setCurrentPage(pageNumber) {
    eventBus.dispatch("pagechanging", {
      source: uiManager,
      pageNumber
    });
  }

  function setFreeTextSize(fontSize) {
    const value = Number(fontSize);
    if (!Number.isFinite(value) || value <= 0) {
      return;
    }
    rememberedParams.freeTextSize = value;
    uiManager.updateParams(AnnotationEditorParamsType.FREETEXT_SIZE, value);
    dirtyTracker.markUserEdited();
    scheduleToolbarRefresh();
  }

  function setFreeTextColor(color) {
    if (typeof color !== "string" || !/^#[\da-f]{6}$/i.test(color)) {
      return;
    }
    rememberedParams.freeTextColor = color;
    uiManager.updateParams(AnnotationEditorParamsType.FREETEXT_COLOR, color);
    dirtyTracker.markUserEdited();
    scheduleToolbarRefresh();
  }

  function setInkThickness(thickness) {
    const value = Number(thickness);
    if (!Number.isFinite(value) || value <= 0) {
      return;
    }
    rememberedParams.inkThickness = value;
    uiManager.updateParams(AnnotationEditorParamsType.INK_THICKNESS, value);
    dirtyTracker.markUserEdited();
    scheduleToolbarRefresh();
  }

  function handleEditorParamInput(event) {
    const target = event.target;
    if (isHexColor(target?.value)) {
      if (target.closest?.(".freeTextEditor .basicColorPicker")) {
        rememberedParams.freeTextColor = target.value;
      } else if (target.closest?.(".inkEditor .basicColorPicker")) {
        rememberedParams.inkColor = target.value;
      }
    }
  }

  function handleEditorParamClick(event) {
    if (event.target?.closest?.(".editToolbar .deleteButton")) {
      scheduleCommentsChange();
      return;
    }
    const colorButton = event.target?.closest?.(".highlightEditor .dropdown button[data-color]");
    const color = colorButton?.dataset?.color;
    if (isHexColor(color)) {
      rememberedParams.highlightColor = color;
    }
  }

  function rememberEditorParams(params) {
    if (Number.isFinite(params.freeTextSize)) {
      rememberedParams.freeTextSize = params.freeTextSize;
    }
    if (isHexColor(params.freeTextColor)) {
      rememberedParams.freeTextColor = params.freeTextColor;
    }
    if (isHexColor(params.highlightColor)) {
      rememberedParams.highlightColor = params.highlightColor;
    }
    if (isHexColor(params.inkColor)) {
      rememberedParams.inkColor = params.inkColor;
    }
    if (Number.isFinite(params.inkThickness)) {
      rememberedParams.inkThickness = params.inkThickness;
    }
  }

  function wrapCreateEditorWithRememberedDefaults(layer) {
    const createAndAddNewEditor = layer.createAndAddNewEditor.bind(layer);
    layer.createAndAddNewEditor = (event, isCentered, data = {}) =>
      createAndAddNewEditor(event, isCentered, {
        ...rememberedEditorDataForMode(mode),
        ...data
      });
  }

  function rememberedEditorDataForMode(currentMode) {
    if (currentMode === AnnotationEditorType.FREETEXT) {
      const data = {};
      if (Number.isFinite(rememberedParams.freeTextSize)) {
        data.fontSize = rememberedParams.freeTextSize;
      }
      if (isHexColor(rememberedParams.freeTextColor)) {
        data.color = rememberedParams.freeTextColor;
      }
      return data;
    }
    if (currentMode === AnnotationEditorType.HIGHLIGHT && isHexColor(rememberedParams.highlightColor)) {
      return { color: rememberedParams.highlightColor };
    }
    return {};
  }

  function undo() {
    uiManager.undo();
    dirtyTracker.syncCommitted();
    onCommentsChange();
    scheduleToolbarRefresh();
  }

  function redo() {
    uiManager.redo();
    dirtyTracker.syncCommitted();
    onCommentsChange();
    scheduleToolbarRefresh();
  }

  function markSaved() {
    dirtyTracker.markSaved();
  }

  function handleEditorKeyDown(event) {
    if (mode === AnnotationEditorType.NONE || event.isComposing) {
      return;
    }
    if (handleUndoRedoShortcut(event)) {
      return;
    }

    if (isDirtyingEditorKey(event) && hasSelectedEditor(viewer)) {
      dirtyTracker.markUserEdited();
      scheduleCommentsChange();
    }

    if (event.key !== "Escape" || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
      return;
    }

    const hadSelection = hasSelectedEditor(viewer);
    const hadTextInputFocus = isTextInputTarget(event.target);
    clearTimeout(escapeCheckTimer);
    escapeCheckTimer = setTimeout(() => {
      escapeCheckTimer = 0;
      if (mode === AnnotationEditorType.NONE || hadSelection || hadTextInputFocus || hasSelectedEditor(viewer)) {
        return;
      }
      if (isTextInputTarget(document.activeElement)) {
        return;
      }
      setMode(AnnotationEditorType.NONE).catch(() => {});
    }, 0);
  }

  function handleUndoRedoShortcut(event) {
    if (!isUndoRedoShortcut(event) || isTextInputTarget(event.target)) {
      return false;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (isRedoShortcut(event)) {
      redo();
    } else {
      undo();
    }
    return true;
  }

  function handleCommentPointerDown(event) {
    if (mode !== PDF_EDITOR_TOOLS.COMMENT || event.button !== 0) {
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (!target?.closest(".annotationEditorLayer") || target.closest(".editToolbar, .annotationCommentButton")) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();

    const editorElement = hitTestEditorElement(event.clientX, event.clientY);
    const editor = editorElement ? uiManager.getEditor(editorElement.id) : null;
    if (editor) {
      uiManager.setSelected(editor);
      editor.editComment();
    }
  }

  function handleEraserPointerDown(event) {
    if (mode !== PDF_EDITOR_TOOLS.ERASER || event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    startEraserStroke();
    eraseEditorAtPoint(event.clientX, event.clientY);
  }

  function handleInkPointerDown(event) {
    if (mode !== AnnotationEditorType.INK || event.button !== 0) {
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (!target?.closest(".annotationEditorLayer") || target.closest(".inkEditor")) {
      return;
    }
    uiManager.unselectAll();
    applyRememberedInkDefaults();
  }

  function applyRememberedDefaultsForMode(currentMode) {
    if (currentMode === AnnotationEditorType.FREETEXT) {
      uiManager.unselectAll();
      if (Number.isFinite(rememberedParams.freeTextSize)) {
        uiManager.updateParams(AnnotationEditorParamsType.FREETEXT_SIZE, rememberedParams.freeTextSize);
      }
      if (isHexColor(rememberedParams.freeTextColor)) {
        uiManager.updateParams(AnnotationEditorParamsType.FREETEXT_COLOR, rememberedParams.freeTextColor);
      }
      return;
    }
    if (currentMode === AnnotationEditorType.HIGHLIGHT) {
      uiManager.unselectAll();
      applyRememberedHighlightDefaults();
      return;
    }
    if (currentMode === AnnotationEditorType.INK) {
      uiManager.unselectAll();
      applyRememberedInkDefaults();
    }
  }

  function applyRememberedInkDefaults() {
    if (isHexColor(rememberedParams.inkColor)) {
      uiManager.updateParams(AnnotationEditorParamsType.INK_COLOR, rememberedParams.inkColor);
    }
    if (Number.isFinite(rememberedParams.inkThickness)) {
      uiManager.updateParams(AnnotationEditorParamsType.INK_THICKNESS, rememberedParams.inkThickness);
    }
  }

  function applyRememberedHighlightDefaults() {
    if (isHexColor(rememberedParams.highlightColor)) {
      uiManager.unselectAll();
      uiManager.updateParams(AnnotationEditorParamsType.HIGHLIGHT_COLOR, rememberedParams.highlightColor);
    }
  }

  function startEraserStroke() {
    eraserAbortController?.abort();
    eraserAbortController = new AbortController();
    erasedEditorIds = new Set();
    const { signal } = eraserAbortController;
    globalThis.addEventListener("pointermove", handleEraserPointerMove, { signal, capture: true });
    globalThis.addEventListener("pointerup", stopEraserStroke, { signal, capture: true });
    globalThis.addEventListener("pointercancel", stopEraserStroke, { signal, capture: true });
    globalThis.addEventListener("blur", stopEraserStroke, { signal });
  }

  function handleEraserPointerMove(event) {
    if (mode !== PDF_EDITOR_TOOLS.ERASER || !eraserAbortController) {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    eraseEditorAtPoint(event.clientX, event.clientY);
  }

  function stopEraserStroke() {
    eraserAbortController?.abort();
    eraserAbortController = null;
    erasedEditorIds = null;
  }

  function handleInkPointerUp() {
    if (mode !== AnnotationEditorType.INK) {
      return;
    }
    schedulePendingInkFinalization();
  }

  function schedulePendingInkFinalization() {
    clearPendingInkFinalization();
    inkFinalizeTimer = setTimeout(() => {
      inkFinalizeTimer = 0;
      if (mode !== AnnotationEditorType.INK) {
        return;
      }
      inkFinalizeFrame = requestAnimationFrame(() => {
        inkFinalizeFrame = 0;
        if (mode === AnnotationEditorType.INK) {
          finalizePendingInkDrawing({ selectEditor: true });
        }
      });
    }, 0);
  }

  function clearPendingInkFinalization() {
    if (inkFinalizeTimer) {
      clearTimeout(inkFinalizeTimer);
      inkFinalizeTimer = 0;
    }
    if (inkFinalizeFrame) {
      cancelAnimationFrame(inkFinalizeFrame);
      inkFinalizeFrame = 0;
    }
  }

  function finalizePendingInkDrawing({ selectEditor }) {
    clearPendingInkFinalization();
    let createdEditor = null;
    for (const { layer } of layers.values()) {
      const editor = layer.endDrawingSession(false);
      if (editor) {
        createdEditor = editor;
      }
    }
    if (!createdEditor) {
      return false;
    }
    if (selectEditor) {
      uiManager.setSelected(createdEditor);
      createdEditor.div?.focus?.({ preventScroll: true });
    }
    dirtyTracker.markUserEdited();
    scheduleToolbarRefresh();
    return true;
  }

  function eraseEditorAtPoint(clientX, clientY) {
    const editorElement = hitTestEditorElement(clientX, clientY);
    if (!editorElement || !viewer.contains(editorElement)) {
      return;
    }
    if (erasedEditorIds?.has(editorElement.id)) {
      return;
    }
    const editor = uiManager.getEditor(editorElement.id);
    if (!editor) {
      return;
    }
    erasedEditorIds?.add(editorElement.id);
    uiManager.setSelected(editor);
    uiManager.delete();
    dirtyTracker.markUserEdited();
    onCommentsChange();
    scheduleToolbarRefresh();
  }

  function hitTestEditorElement(clientX, clientY) {
    const candidates = editorElementsContainingPoint(clientX, clientY);
    if (candidates.length === 0) {
      return null;
    }

    const domEditor = topmostDomEditorAtPoint(clientX, clientY);
    if (domEditor && candidates.includes(domEditor)) {
      return domEditor;
    }

    return candidates[0];
  }

  function topmostDomEditorAtPoint(clientX, clientY) {
    for (const element of document.elementsFromPoint(clientX, clientY)) {
      const editorElement = element.closest?.(EDITOR_ELEMENT_SELECTOR);
      if (editorElement && viewer.contains(editorElement)) {
        return editorElement;
      }
    }
    return null;
  }

  function editorElementsContainingPoint(clientX, clientY) {
    const candidates = [];
    for (const editor of viewer.querySelectorAll(`.annotationEditorLayer ${EDITOR_ELEMENT_SELECTOR}`)) {
      if (editor.classList.contains("hidden")) {
        continue;
      }
      const rect = editor.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        continue;
      }
      if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
        continue;
      }
      candidates.push({
        editor,
        area: rect.width * rect.height
      });
    }
    candidates.sort((a, b) => a.area - b.area);
    return candidates.map(({ editor }) => editor);
  }

  function handleHighlightPointerDown(event) {
    if (mode !== AnnotationEditorType.HIGHLIGHT || !event.target?.closest?.(".textLayer")) {
      highlightPointerDownCount = null;
      return;
    }
    applyRememberedHighlightDefaults();
    highlightPointerDownCount = countHighlightEditors(viewer);
  }

  function handleHighlightPointerUp() {
    if (mode !== AnnotationEditorType.HIGHLIGHT || highlightPointerDownCount === null) {
      return;
    }
    const beforeCount = highlightPointerDownCount;
    highlightPointerDownCount = null;
    setTimeout(() => {
      if (mode === AnnotationEditorType.NONE) {
        return;
      }
      if (countHighlightEditors(viewer) > beforeCount) {
        dirtyTracker.markUserEdited();
        scheduleToolbarRefresh();
      }
    }, 0);
  }

  async function renderPageLayer({ page, pageNumber, pageElement, viewport, textLayer }) {
    destroyPageLayer(pageNumber);
    const annotationLayer = await renderEditableAnnotationLayer({
      page,
      pageElement,
      viewport,
      uiManager,
      commentManager,
      annotationStorage: pdfDocument.annotationStorage
    });
    const div = document.createElement("div");
    div.className = "annotationEditorLayer";
    div.setAttribute("translate", "no");
    pageElement.append(div);

    const drawLayer = new DrawLayer({
      pageIndex: pageNumber - 1
    });
    drawLayer.setParent(div);

    const layer = new AnnotationEditorLayer({
      uiManager,
      pageIndex: pageNumber - 1,
      div,
      structTreeLayer: null,
      accessibilityManager: null,
      annotationLayer,
      drawLayer,
      textLayer: { div: textLayer },
      viewport,
      l10n
    });
    wrapCreateEditorWithRememberedDefaults(layer);
    layers.set(pageNumber, { layer, drawLayer });
    layer.render({ viewport });
    // The layer registers itself with PDF.js during construction. If editing is already enabled,
    // PDF.js calls enable() from addLayer(); calling it here again duplicates existing editors.
    layer.updateMode(pdfModeForTool(mode));
    scheduleToolbarRefresh();
  }

  function destroyPageLayer(pageNumber) {
    const pageLayer = layers.get(pageNumber);
    if (!pageLayer) {
      return;
    }
    pageLayer.layer.destroy();
    pageLayer.drawLayer.destroy();
    layers.delete(pageNumber);
  }

  async function saveDocument() {
    commitOrRemove();
    const shouldRemainUnsaved = dirtyTracker.hasUnsavedChanges();
    const data = pdfDocument.annotationStorage.size > 0 ? await pdfDocument.saveDocument() : await pdfDocument.getData();
    // PDF.js resets annotationStorage.modified while serializing. The user has not saved the downloaded file yet.
    if (shouldRemainUnsaved) {
      dirtyTracker.markUserEdited();
    }
    return data;
  }

  async function getCommentItems() {
    return commentIndex.getItems(uiManager);
  }

  function commitOrRemove() {
    if (mode === AnnotationEditorType.INK) {
      finalizePendingInkDrawing({ selectEditor: false });
    }
    uiManager.commitOrRemove();
    dirtyTracker.syncCommitted();
  }

  function destroy() {
    for (const pageNumber of [...layers.keys()]) {
      destroyPageLayer(pageNumber);
    }
    uiManager.destroy();
    if (toolbarRefreshFrame) {
      cancelAnimationFrame(toolbarRefreshFrame);
      toolbarRefreshFrame = 0;
    }
    clearTimeout(commentsRefreshTimer);
    commentsRefreshTimer = 0;
    clearTimeout(escapeCheckTimer);
    clearPendingInkFinalization();
    stopEraserStroke();
    delete viewer.dataset.editorTool;
    container.removeEventListener("scroll", scheduleToolbarRefresh);
    container.removeEventListener("input", handleEditorParamInput, true);
    container.removeEventListener("click", handleEditorParamClick, true);
    container.removeEventListener("pointerdown", handleCommentPointerDown, true);
    container.removeEventListener("pointerdown", handleInkPointerDown, true);
    container.removeEventListener("pointerdown", handleEraserPointerDown, true);
    container.removeEventListener("pointerdown", handleHighlightPointerDown, true);
    container.removeEventListener("pointerup", scheduleToolbarRefresh, true);
    container.removeEventListener("focusin", scheduleToolbarRefresh, true);
    globalThis.removeEventListener("keydown", handleEditorKeyDown, true);
    globalThis.removeEventListener("pointerup", handleInkPointerUp, true);
    globalThis.removeEventListener("pointerup", handleHighlightPointerUp, true);
    globalThis.removeEventListener("resize", scheduleToolbarRefresh);
    commentManager.destroy();
    dirtyTracker.destroy();
  }

  return {
    getMode: () => mode,
    setMode,
    setScale,
    setCurrentPage,
    setFreeTextSize,
    setFreeTextColor,
    commitOrRemove,
    undo,
    redo,
    hasUnsavedChanges: () => dirtyTracker.hasUnsavedChanges(),
    markSaved,
    getCommentItems,
    renderPageLayer,
    destroyPageLayer,
    saveDocument,
    destroy
  };
}

function normalizeEditorParams(details = []) {
  const params = {};
  for (const [type, value] of details) {
    if (type === AnnotationEditorParamsType.FREETEXT_SIZE) {
      params.freeTextSize = value;
    } else if (type === AnnotationEditorParamsType.FREETEXT_COLOR) {
      params.freeTextColor = value;
    } else if (type === AnnotationEditorParamsType.HIGHLIGHT_COLOR) {
      params.highlightColor = value;
    } else if (type === AnnotationEditorParamsType.INK_COLOR) {
      params.inkColor = value;
    } else if (type === AnnotationEditorParamsType.INK_THICKNESS) {
      params.inkThickness = value;
    }
  }
  return params;
}

function isHexColor(value) {
  return typeof value === "string" && /^#[\da-f]{6}$/i.test(value);
}

function isUndoRedoShortcut(event) {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) {
    return false;
  }
  const key = String(event.key || "").toLowerCase();
  return key === "z" || key === "y";
}

function isRedoShortcut(event) {
  const key = String(event.key || "").toLowerCase();
  return key === "y" || (key === "z" && event.shiftKey);
}

function isTextInputTarget(target) {
  const element = target instanceof Element ? target : null;
  if (!element) {
    return false;
  }
  const tagName = element.tagName.toLowerCase();
  return Boolean(
    element.isContentEditable ||
      tagName === "input" ||
      tagName === "textarea" ||
      tagName === "select" ||
      element.closest("[contenteditable='true']")
  );
}

function countHighlightEditors(root) {
  return root.querySelectorAll(".annotationEditorLayer .highlightEditor").length;
}

async function renderEditableAnnotationLayer({ page, pageElement, viewport, uiManager, commentManager, annotationStorage }) {
  const annotations = await page.getAnnotations({ intent: "display" });
  const editableAnnotations = annotations
    .filter((annotation) => EDITABLE_ANNOTATION_TYPES.has(annotation.annotationType))
    .map((annotation) => ({
      ...annotation,
      isEditable: true
    }));
  if (editableAnnotations.length === 0) {
    return null;
  }

  const div = document.createElement("div");
  div.className = "annotationLayer";
  div.setAttribute("translate", "no");
  div.hidden = true;
  pageElement.append(div);

  const annotationLayer = new AnnotationLayer({
    div,
    accessibilityManager: null,
    annotationCanvasMap: null,
    annotationEditorUIManager: uiManager,
    page,
    viewport,
    structTreeLayer: null,
    commentManager,
    linkService: createAnnotationLinkService(),
    annotationStorage
  });
  await annotationLayer.render({
    annotations: editableAnnotations,
    viewport,
    renderForms: true,
    enableComment: true
  });
  return annotationLayer;
}

const EDITABLE_ANNOTATION_TYPES = new Set([
  AnnotationType.FREETEXT,
  AnnotationType.HIGHLIGHT,
  AnnotationType.INK,
  AnnotationType.STAMP
]);

function createAnnotationLinkService() {
  return {
    eventBus: null,
    addLinkAttributes(link, url, newWindow = false) {
      if (!url) {
        return;
      }
      link.href = url;
      if (newWindow) {
        link.target = "_blank";
      }
      link.rel = "noopener noreferrer";
    },
    getDestinationHash() {
      return "";
    },
    navigateTo() {}
  };
}

function createPdfEditorL10n() {
  return {
    async get(key, args = null, fallback = "") {
      return fallback || key || "";
    },
    async translate() {}
  };
}
