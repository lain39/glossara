import { AnnotationMode, AnnotationType, getDocument, GlobalWorkerOptions, TextLayer } from "../vendor/pdfjs/pdf.mjs";
import { resolvePdfDestination, resolvePdfDestinationLocation } from "./pdf-destination.js";
import { createSearchMatcher } from "./pdf-search.js";

GlobalWorkerOptions.workerSrc = chrome.runtime.getURL("src/vendor/pdfjs/pdf.worker.mjs");

const RENDER_ROOT_MARGIN = "1400px 0px";

export async function loadPdfDocument(fileUrl) {
  const loadingTask = getDocument({
    url: fileUrl,
    withCredentials: false
  });
  return loadingTask.promise;
}

export async function calculateBaseScale({ pdfDocument, maxPageWidth }) {
  const firstPage = await pdfDocument.getPage(1);
  const firstViewport = firstPage.getViewport({ scale: 1 });
  return Math.max(0.2, maxPageWidth / firstViewport.width);
}

export function createLazyPdfRenderer({
  pdfDocument,
  container,
  scrollContainer,
  getSearchState = () => null,
  editor = null,
  onNavigateToDest,
  onError = () => {}
}) {
  let generation = 0;
  let observer = null;
  let states = new Map();
  let revealCurrentSearchHighlight = false;
  let currentScale = 1;
  let canvasEditingMode = false;
  const pageSizeCache = new Map();

  async function render({ scale }) {
    destroyCurrentRender();
    currentScale = scale;
    const currentGeneration = ++generation;
    const pages = [];
    states = new Map();
    container.textContent = "";

    for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
      if (currentGeneration !== generation) {
        return { pageCount: pdfDocument.numPages, scale, pages };
      }
      const pageSize = await getPageSize(pageNumber);
      if (currentGeneration !== generation) {
        return { pageCount: pdfDocument.numPages, scale, pages };
      }
      const viewport = {
        width: pageSize.width * scale,
        height: pageSize.height * scale
      };
      const pageElement = createPageShell({ pageNumber, viewport, scale });
      const state = {
        pdfDocument,
        renderGeneration: currentGeneration,
        pageNumber,
        scale,
        pageElement,
        status: "idle",
        renderTask: null,
        renderToken: 0,
        textContent: null,
        editor
      };
      states.set(pageElement, state);
      container.append(pageElement);
      pages.push(pageElement);
    }

    observer = createObserver(currentGeneration);
    for (const pageElement of pages) {
      observer.observe(pageElement);
    }

    return {
      pageCount: pdfDocument.numPages,
      scale,
      pages
    };
  }

  function createObserver(currentGeneration) {
    if (!("IntersectionObserver" in globalThis)) {
      return {
        observe(pageElement) {
          const state = states.get(pageElement);
          renderVisiblePage(state, currentGeneration).catch(onError);
        },
        disconnect() {}
      };
    }
    return new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const state = states.get(entry.target);
          if (!state) {
            continue;
          }
          if (entry.isIntersecting) {
            renderVisiblePage(state, currentGeneration).catch(onError);
          } else {
            unloadPage(state);
          }
        }
      },
      {
        root: scrollContainer,
        rootMargin: RENDER_ROOT_MARGIN,
        threshold: 0
      }
    );
  }

  async function renderVisiblePage(state, currentGeneration) {
    if (!state || state.status === "rendering" || state.status === "rendered" || currentGeneration !== generation) {
      return;
    }
    state.status = "rendering";
    const renderToken = state.renderToken + 1;
    state.renderToken = renderToken;
    const isActive = () => currentGeneration === generation && state.renderToken === renderToken && state.status === "rendering";
    const page = await pdfDocument.getPage(state.pageNumber);
    if (!isActive()) {
      state.status = "idle";
      return;
    }
    const rendered = await renderPageContent({
      pdfDocument,
      page,
      pageElement: state.pageElement,
      scale: state.scale,
      state,
      isActive,
      getSearchState,
      editor,
      editing: canvasEditingMode,
      onCurrentSearchHighlightApplied,
      onNavigateToDest
    })
      .then(() => isActive())
      .catch((error) => {
        state.renderTask = null;
        state.status = "idle";
        if (!isRenderCancelled(error)) {
          throw error;
        }
        return false;
      });
    if (rendered && currentGeneration === generation) {
      state.status = "rendered";
    }
  }

  function destroyCurrentRender() {
    observer?.disconnect();
    observer = null;
    for (const state of states.values()) {
      unloadPage(state);
    }
  }

  function destroy() {
    generation += 1;
    destroyCurrentRender();
    states = new Map();
    container.textContent = "";
  }

  function refreshSearchHighlights() {
    for (const state of states.values()) {
      if (state.status !== "rendered" || !state.textContent) {
        continue;
      }
      const textLayer = state.pageElement.querySelector(".textLayer");
      if (!textLayer) {
        continue;
      }
      const hasCurrentHighlight = applySearchHighlights({
        pageElement: state.pageElement,
        pageNumber: state.pageNumber,
        textLayer,
        searchState: getSearchState()
      });
      if (hasCurrentHighlight) {
        onCurrentSearchHighlightApplied();
      }
    }
  }

  function revealCurrentSearchMatch() {
    revealCurrentSearchHighlight = true;
    if (scrollCurrentSearchHighlightIntoView()) {
      revealCurrentSearchHighlight = false;
    }
  }

  async function rerenderVisibleCanvases({ editing = false } = {}) {
    canvasEditingMode = Boolean(editing);
    const currentGeneration = generation;
    const tasks = [];
    for (const state of states.values()) {
      if (state.status !== "rendered") {
        continue;
      }
      tasks.push(
        rerenderPageCanvas(state, currentGeneration, canvasEditingMode).catch((error) => {
          if (!isRenderCancelled(error)) {
            onError(error);
          }
        })
      );
    }
    await Promise.all(tasks);
  }

  async function getPageSize(pageNumber) {
    const cached = pageSizeCache.get(pageNumber);
    if (cached) {
      return cached;
    }
    const page = await pdfDocument.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const pageSize = {
      width: viewport.width,
      height: viewport.height
    };
    pageSizeCache.set(pageNumber, pageSize);
    return pageSize;
  }

  async function getDestinationLocation(destination) {
    return resolvePdfDestinationLocation({
      pdfDocument,
      destination,
      scale: currentScale
    });
  }

  return {
    render,
    rerenderVisibleCanvases,
    refreshSearchHighlights,
    revealCurrentSearchMatch,
    getDestinationLocation,
    destroy
  };

  function onCurrentSearchHighlightApplied() {
    if (!revealCurrentSearchHighlight) {
      return;
    }
    if (scrollCurrentSearchHighlightIntoView()) {
      revealCurrentSearchHighlight = false;
    }
  }

  function scrollCurrentSearchHighlightIntoView() {
    const currentHighlight = container.querySelector(".pdf-search-highlight.is-current");
    if (!currentHighlight) {
      return false;
    }
    const highlightRect = currentHighlight.getBoundingClientRect();
    const containerRect = scrollContainer.getBoundingClientRect();
    const top =
      highlightRect.top -
      containerRect.top +
      scrollContainer.scrollTop -
      scrollContainer.clientHeight / 2 +
      highlightRect.height / 2;
    const left =
      highlightRect.left -
      containerRect.left +
      scrollContainer.scrollLeft -
      scrollContainer.clientWidth / 2 +
      highlightRect.width / 2;
    scrollContainer.scrollTo({
      top: Math.max(0, top),
      left: Math.max(0, left),
      behavior: "auto"
    });
    return true;
  }
}

function createPageShell({ pageNumber, viewport, scale }) {
  const pageElement = document.createElement("section");
  pageElement.className = "pdf-page";
  pageElement.dataset.pageNumber = String(pageNumber);
  pageElement.style.width = `${viewport.width}px`;
  pageElement.style.height = `${viewport.height}px`;
  pageElement.style.setProperty("--total-scale-factor", String(scale));
  pageElement.style.setProperty("--scale-round-x", "1px");
  pageElement.style.setProperty("--scale-round-y", "1px");
  appendPlaceholder(pageElement);
  return pageElement;
}

async function renderPageContent({
  pdfDocument,
  page,
  pageElement,
  scale,
  state,
  isActive,
  getSearchState,
  editor,
  editing,
  onCurrentSearchHighlightApplied,
  onNavigateToDest
}) {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.className = "pdf-canvas";
  const outputScale = Math.min(Math.max(globalThis.devicePixelRatio || 1, 2), 3);
  canvas.width = Math.ceil(viewport.width * outputScale);
  canvas.height = Math.ceil(viewport.height * outputScale);
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;

  const textLayer = document.createElement("div");
  textLayer.className = "textLayer";
  textLayer.setAttribute("translate", "no");

  const linkLayer = document.createElement("div");
  linkLayer.className = "pdf-link-layer";
  linkLayer.setAttribute("translate", "no");

  pageElement.replaceChildren(canvas, textLayer, linkLayer);

  const context = canvas.getContext("2d", { alpha: false });
  state.renderTask = page.render({
    canvasContext: context,
    viewport,
    annotationMode: AnnotationMode.ENABLE_STORAGE,
    isEditing: editing,
    transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null
  });
  await state.renderTask.promise;
  state.renderTask = null;
  if (!isActive()) {
    return;
  }

  const textContent = await page.getTextContent();
  state.textContent = textContent;
  if (!isActive()) {
    return;
  }
  const layer = new TextLayer({
    textContentSource: textContent,
    container: textLayer,
    viewport
  });
  await layer.render();
  if (!isActive()) {
    return;
  }
  const hasCurrentHighlight = applySearchHighlights({
    pageElement,
    pageNumber: state.pageNumber,
    textLayer,
    searchState: getSearchState()
  });
  if (hasCurrentHighlight) {
    onCurrentSearchHighlightApplied();
  }
  await renderLinkLayer({
    pdfDocument,
    page,
    viewport,
    container: linkLayer,
    onNavigateToDest
  });
  if (!isActive()) {
    return;
  }
  await editor?.renderPageLayer({
    page,
    pageNumber: state.pageNumber,
    pageElement,
    viewport,
    textLayer
  });

}

async function rerenderPageCanvas(state, currentGeneration, editing) {
  if (state.renderTask) {
    state.renderTask.cancel();
    state.renderTask = null;
  }
  const renderToken = state.renderToken + 1;
  state.renderToken = renderToken;
  const isActive = () => currentGeneration === state.renderGeneration && state.renderToken === renderToken;
  const page = await state.pdfDocument.getPage(state.pageNumber);
  if (!isActive()) {
    return;
  }
  const viewport = page.getViewport({ scale: state.scale });
  const nextCanvas = createPageCanvas(viewport);
  await renderCanvas({
    page,
    canvas: nextCanvas,
    viewport,
    state,
    annotationMode: AnnotationMode.ENABLE_STORAGE,
    editing
  });
  if (!isActive()) {
    return;
  }
  const currentCanvas = state.pageElement.querySelector(".pdf-canvas");
  if (currentCanvas) {
    currentCanvas.replaceWith(nextCanvas);
  } else {
    state.pageElement.prepend(nextCanvas);
  }
}

async function renderCanvas({ page, canvas, viewport, state, annotationMode, editing }) {
  const outputScale = Math.min(Math.max(globalThis.devicePixelRatio || 1, 2), 3);
  const context = canvas.getContext("2d", { alpha: false });
  const renderTask = page.render({
    canvasContext: context,
    viewport,
    annotationMode,
    isEditing: editing,
    transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : null
  });
  state.renderTask = renderTask;
  try {
    await renderTask.promise;
  } finally {
    if (state.renderTask === renderTask) {
      state.renderTask = null;
    }
  }
}

function createPageCanvas(viewport) {
  const canvas = document.createElement("canvas");
  canvas.className = "pdf-canvas";
  const outputScale = Math.min(Math.max(globalThis.devicePixelRatio || 1, 2), 3);
  canvas.width = Math.ceil(viewport.width * outputScale);
  canvas.height = Math.ceil(viewport.height * outputScale);
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;
  return canvas;
}

function unloadPage(state) {
  if (!state || state.status === "idle") {
    return;
  }
  if (state.renderTask) {
    state.renderTask.cancel();
    state.renderTask = null;
  }
  state.renderToken += 1;
  state.editor?.destroyPageLayer(state.pageNumber);
  state.textContent = null;
  state.pageElement.textContent = "";
  appendPlaceholder(state.pageElement);
  state.status = "idle";
}

function appendPlaceholder(pageElement) {
  const placeholder = document.createElement("div");
  placeholder.className = "pdf-page-placeholder";
  pageElement.append(placeholder);
}

function isRenderCancelled(error) {
  return error?.name === "RenderingCancelledException";
}

function applySearchHighlights({ pageElement, pageNumber, textLayer, searchState }) {
  pageElement.querySelector(".pdf-search-highlight-layer")?.remove();
  if (!searchState?.query?.trim()) {
    return false;
  }
  let matcher = null;
  try {
    matcher = createSearchMatcher(searchState);
  } catch {
    return false;
  }
  if (!matcher) {
    return false;
  }
  const textRecord = buildTextLayerRecord(textLayer);
  const matches = findMatchesInRawText({ pageNumber, pageText: textRecord.text, matcher });
  if (matches.length === 0) {
    return false;
  }

  const highlightLayer = document.createElement("div");
  highlightLayer.className = "pdf-search-highlight-layer";
  pageElement.append(highlightLayer);

  const pageRect = pageElement.getBoundingClientRect();
  const currentPageMatchIndex =
    searchState.currentMatch?.pageNumber === pageNumber ? searchState.currentMatch.pageMatchIndex : -1;
  let hasCurrentHighlight = false;

  for (const [matchIndex, match] of matches.entries()) {
    const matchStart = match.index;
    const matchEnd = match.index + match.length;
    for (const segment of textRecord.segments) {
      if (segment.end <= matchStart || segment.start >= matchEnd) {
        continue;
      }
      appendRangeHighlights({
        highlightLayer,
        pageRect,
        segment,
        startOffset: Math.max(0, matchStart - segment.start),
        endOffset: Math.min(segment.length, matchEnd - segment.start),
        current: matchIndex === currentPageMatchIndex
      });
      if (matchIndex === currentPageMatchIndex) {
        hasCurrentHighlight = true;
      }
    }
  }
  return hasCurrentHighlight;
}

function buildTextLayerRecord(textLayer) {
  const spans = Array.from(textLayer.querySelectorAll("span"));
  const segments = [];
  let text = "";
  for (const span of spans) {
    const node = firstTextNode(span);
    const value = node?.nodeValue || "";
    if (!value) {
      continue;
    }
    if (text) {
      text += " ";
    }
    const start = text.length;
    text += value;
    const end = text.length;
    segments.push({
      node,
      start,
      end,
      length: end - start
    });
  }
  return { text, segments };
}

function findMatchesInRawText({ pageNumber, pageText, matcher }) {
  if (matcher.type === "regex") {
    return findRawRegexMatches({ pageNumber, pageText, regex: matcher.regex });
  }
  const haystack = matcher.caseSensitive ? pageText : pageText.toLocaleLowerCase();
  const matches = [];
  let index = haystack.indexOf(matcher.query);
  while (index !== -1) {
    matches.push({ pageNumber, index, length: matcher.query.length });
    index = haystack.indexOf(matcher.query, index + Math.max(matcher.query.length, 1));
  }
  return matches;
}

function findRawRegexMatches({ pageNumber, pageText, regex }) {
  const matches = [];
  regex.lastIndex = 0;
  let match = regex.exec(pageText);
  while (match) {
    if (match[0].length > 0) {
      matches.push({ pageNumber, index: match.index, length: match[0].length });
    }
    regex.lastIndex = Math.max(regex.lastIndex, match.index + Math.max(match[0].length, 1));
    match = regex.exec(pageText);
  }
  return matches;
}

function appendRangeHighlights({ highlightLayer, pageRect, segment, startOffset, endOffset, current }) {
  if (endOffset <= startOffset) {
    return;
  }
  const range = document.createRange();
  range.setStart(segment.node, Math.min(startOffset, segment.node.nodeValue.length));
  range.setEnd(segment.node, Math.min(endOffset, segment.node.nodeValue.length));
  for (const rect of range.getClientRects()) {
    const highlight = document.createElement("div");
    highlight.className = current ? "pdf-search-highlight is-current" : "pdf-search-highlight";
    Object.assign(highlight.style, {
      left: `${rect.left - pageRect.left}px`,
      top: `${rect.top - pageRect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`
    });
    highlightLayer.append(highlight);
  }
  range.detach();
}

function firstTextNode(element) {
  for (const node of element.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      return node;
    }
  }
  return null;
}

async function renderLinkLayer({ pdfDocument, page, viewport, container, onNavigateToDest }) {
  const annotations = await page.getAnnotations({ intent: "display" });
  const links = annotations.filter((annotation) => annotation.annotationType === AnnotationType.LINK);
  for (const link of links) {
    const rect = normalizeViewportRect(viewport.convertToViewportRectangle(link.rect));
    const anchor = document.createElement("a");
    anchor.className = "pdf-link-annotation";
    anchor.href = link.url || "#";
    anchor.title = link.url || "";
    Object.assign(anchor.style, {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`
    });

    if (link.dest) {
      anchor.removeAttribute("href");
      anchor.addEventListener("click", async (event) => {
        event.preventDefault();
        const destination = await resolvePdfDestination(pdfDocument, link.dest);
        if (destination) {
          onNavigateToDest?.(destination);
        }
      });
    } else if (link.url) {
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";
    } else {
      continue;
    }

    container.append(anchor);
  }
}

function normalizeViewportRect(rect) {
  const left = Math.min(rect[0], rect[2]);
  const top = Math.min(rect[1], rect[3]);
  const right = Math.max(rect[0], rect[2]);
  const bottom = Math.max(rect[1], rect[3]);
  return {
    left,
    top,
    width: right - left,
    height: bottom - top
  };
}
