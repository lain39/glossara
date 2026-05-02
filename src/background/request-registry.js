const translationControllers = new Map();
const ocrControllers = new Map();

export function startTranslationRequest(tabId) {
  abortTranslationRequest(tabId);
  const controller = new AbortController();
  translationControllers.set(tabId, controller);
  return controller;
}

export function finishTranslationRequest(tabId, controller) {
  if (translationControllers.get(tabId) === controller) {
    translationControllers.delete(tabId);
  }
}

export function abortTabRequests(tabId) {
  abortTranslationRequest(tabId);
  abortOcrRequest(tabId);
}

export function startOcrRequest(tabId) {
  abortOcrRequest(tabId);
  const controller = new AbortController();
  ocrControllers.set(tabId, controller);
  return controller;
}

export function finishOcrRequest(tabId, controller) {
  if (ocrControllers.get(tabId) === controller) {
    ocrControllers.delete(tabId);
  }
}

function abortTranslationRequest(tabId) {
  const controller = translationControllers.get(tabId);
  if (controller) {
    controller.abort();
    translationControllers.delete(tabId);
  }
}

function abortOcrRequest(tabId) {
  const controller = ocrControllers.get(tabId);
  if (controller) {
    controller.abort();
    ocrControllers.delete(tabId);
  }
}
