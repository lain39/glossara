import { AnnotationType } from "../vendor/pdfjs/pdf.mjs";
import { EDITOR_ELEMENT_SELECTOR } from "./pdf-editor-tools.js";

export function createPdfCommentIndex({
  pdfDocument,
  viewer,
  layers,
  getScale
}) {
  let nativeItemsPromise = null;
  const locationCache = new Map();
  const overrides = new Map();

  function setScale() {
    locationCache.clear();
  }

  function rememberCommentChange(editor, text) {
    if (!editor) {
      return;
    }
    const key = commentKeyForEditor(editor);
    if (!key) {
      return;
    }
    if (!String(text || "").trim()) {
      overrides.delete(key);
      return;
    }
    const pageNumber = editor.pageIndex + 1;
    const element = editor.div || viewer.querySelector(`#${cssEscape(editor.id)}`);
    const location = (element ? locationFromEditorElement(layers, element, pageNumber) : null) || locationFromPdfRect(null, null);
    overrides.set(key, {
      key,
      pageNumber,
      summary: summarizeComment(text),
      location,
      sortTop: location.offsetTop
    });
  }

  async function getItems(uiManager) {
    nativeItemsPromise ||= collectNativeCommentItems({ pdfDocument });
    const items = new Map();
    const deletedKeys = new Set();
    for (const item of await locateNativeItems(await nativeItemsPromise)) {
      items.set(item.key, item);
    }
    applyCommentOverrides(items, deletedKeys, overrides);
    for (const item of await collectStoredCommentItems({ pdfDocument, getLocationForRect })) {
      if (item.deleted) {
        items.delete(item.key);
        deletedKeys.add(item.key);
      } else {
        deletedKeys.delete(item.key);
        items.set(item.key, mergeCommentItem(items.get(item.key), item));
      }
    }
    for (const item of collectEditorCommentItems({ viewer, layers, uiManager })) {
      deletedKeys.delete(item.key);
      items.set(item.key, item);
    }
    applyCommentOverrides(items, deletedKeys, overrides);
    return [...items.values()].sort(
      (a, b) => a.pageNumber - b.pageNumber || commentSortTop(a) - commentSortTop(b)
    );
  }

  async function locateNativeItems(items) {
    const located = [];
    for (const item of items) {
      const location = await getLocationForRect(item.pageNumber, item.rect);
      located.push({
        ...item,
        location,
        sortTop: location.offsetTop
      });
    }
    return located;
  }

  async function getLocationForRect(pageNumber, rect) {
    if (!rect) {
      return locationFromPdfRect(null, null);
    }
    const scale = getScale();
    const cacheKey = `${scale}:${pageNumber}:${rect.join(",")}`;
    const cached = locationCache.get(cacheKey);
    if (cached) {
      return cached;
    }
    const page = await pdfDocument.getPage(pageNumber);
    const location = locationFromPdfRect(rect, page.getViewport({ scale }));
    locationCache.set(cacheKey, location);
    return location;
  }

  return {
    getItems,
    rememberCommentChange,
    setScale
  };
}

export async function collectNativeCommentItems({ pdfDocument }) {
  const items = [];
  for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber += 1) {
    const page = await pdfDocument.getPage(pageNumber);
    const annotations = await page.getAnnotations({ intent: "display" });
    for (const annotation of annotations) {
      if (!isNativeCommentAnnotation(annotation)) {
        continue;
      }
      const text = annotation.contentsObj?.str || annotation.contents || "";
      if (!text || !annotation.rect) {
        continue;
      }
      items.push({
        key: `native.${annotation.id || `${pageNumber}.${items.length}`}`,
        pageNumber,
        summary: summarizeComment(text),
        rect: annotation.rect.slice()
      });
    }
  }
  return items;
}

export function isNativeCommentAnnotation(annotation) {
  if (!annotation || annotation.annotationType === AnnotationType.POPUP) {
    return false;
  }
  if (annotation.annotationType === AnnotationType.TEXT) {
    return true;
  }
  return Boolean(annotation.popupRef);
}

export async function collectStoredCommentItems({ pdfDocument, getLocationForRect }) {
  const storageMap = pdfDocument.annotationStorage.serializable.map;
  if (!(storageMap instanceof Map) || storageMap.size === 0) {
    return [];
  }
  const items = [];
  for (const [key, value] of storageMap) {
    const text = commentTextFromPopup(value?.popup);
    const pageNumber = Number(value?.pageIndex) + 1;
    const itemKey = storedCommentKey(key, value);
    if (!itemKey || !Number.isFinite(pageNumber)) {
      continue;
    }
    const location = value?.rect ? await getLocationForRect(pageNumber, value.rect) : null;
    if (value?.deleted || value?.popup?.deleted || (value?.popup && !text)) {
      items.push({
        key: itemKey,
        deleted: true,
        pageNumber,
        location,
        sortTop: location?.offsetTop
      });
      continue;
    }
    if (!text) {
      continue;
    }
    items.push({
      key: itemKey,
      pageNumber,
      summary: summarizeComment(text),
      location,
      sortTop: location?.offsetTop
    });
  }
  return items;
}

export function collectEditorCommentItems({ viewer, layers, uiManager }) {
  const items = [];
  for (const element of viewer.querySelectorAll(`.annotationEditorLayer ${EDITOR_ELEMENT_SELECTOR}`)) {
    const editor = uiManager.getEditor(element.id);
    const text = commentTextFromEditor(editor);
    if (!editor || !text) {
      continue;
    }
    const pageNumber = editor.pageIndex + 1;
    const location = locationFromEditorElement(layers, element, pageNumber) || locationFromPdfRect(editor.getPDFRect(), null);
    items.push({
      key: commentKeyForEditor(editor),
      pageNumber,
      summary: summarizeComment(text),
      location,
      sortTop: location.offsetTop
    });
  }
  return items;
}

export function applyCommentOverrides(items, deletedKeys, overrides) {
  for (const [key, item] of overrides) {
    if (deletedKeys.has(key)) {
      continue;
    }
    if (item.deleted) {
      items.delete(key);
    } else if (items.has(key)) {
      items.set(key, mergeCommentItem(items.get(key), item));
    }
  }
}

export function mergeCommentItem(previous, next) {
  if (!previous) {
    return next;
  }
  return {
    ...previous,
    ...next,
    location: next.location || previous.location,
    sortTop: Number.isFinite(next.sortTop) ? next.sortTop : previous.sortTop
  };
}

export function commentTextFromEditor(editor) {
  if (!editor?.hasComment) {
    return "";
  }
  return commentTextFromPopup(editor.comment);
}

export function commentTextFromPopup(popup) {
  if (typeof popup === "string") {
    return popup;
  }
  return popup?.contents || popup?.text || "";
}

export function summarizeComment(text) {
  const normalized = String(text || "").replace(/\s+/g, " ").trim();
  if (normalized.length <= 80) {
    return normalized;
  }
  return `${normalized.slice(0, 79)}…`;
}

export function commentKeyForEditor(editor) {
  if (editor.annotationElementId) {
    return `native.${editor.annotationElementId}`;
  }
  if (editor.id) {
    return `editor.${editor.id}`;
  }
  return "";
}

export function storedCommentKey(key, value) {
  if (value?.id) {
    return `native.${value.id}`;
  }
  if (value?.annotationElementId) {
    return `native.${value.annotationElementId}`;
  }
  return key ? `editor.${key}` : "";
}

export function locationFromEditorElement(layers, element, pageNumber) {
  const pageLayer = layers.get(pageNumber);
  if (!pageLayer) {
    return null;
  }
  const pageRect = pageLayer.layer.div.getBoundingClientRect();
  const editorRect = element.getBoundingClientRect();
  return {
    pageNumber,
    offsetTop: Math.max(0, editorRect.top - pageRect.top),
    offsetLeft: Math.max(0, editorRect.left - pageRect.left)
  };
}

export function locationFromPdfRect(rect, viewport) {
  if (viewport?.convertToViewportPoint && rect) {
    const [left, top] = viewport.convertToViewportPoint(rect[0], rect[3]);
    return {
      offsetTop: Math.max(0, top),
      offsetLeft: Math.max(0, left)
    };
  }
  return {
    offsetTop: 0,
    offsetLeft: 0
  };
}

function commentSortTop(item) {
  return Number.isFinite(item?.sortTop) ? item.sortTop : 0;
}

function cssEscape(value) {
  if (globalThis.CSS?.escape) {
    return CSS.escape(value);
  }
  return String(value || "").replace(/["'\\#.:,[\]>+~*^$|=]/g, "\\$&");
}
