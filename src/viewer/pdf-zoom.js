export const PDF_ZOOM_LEVELS = Object.freeze([
  0.5,
  0.6,
  0.7,
  0.75,
  0.8,
  0.9,
  1,
  1.1,
  1.2,
  1.25,
  1.3,
  1.4,
  1.5,
  1.6,
  1.7,
  1.75,
  1.8,
  1.9,
  2
]);

export function createPdfZoom({
  select,
  zoomOutButton,
  zoomInButton,
  levels = PDF_ZOOM_LEVELS,
  initialZoom = 1,
  onChange = () => {}
}) {
  requireElement(select, "select");
  requireElement(zoomOutButton, "zoomOutButton");
  requireElement(zoomInButton, "zoomInButton");

  let userZoom = normalizeZoom(initialZoom, levels);
  let busy = false;

  populateSelect();
  syncControls();

  zoomOutButton.addEventListener("click", () => stepZoom(-1));
  zoomInButton.addEventListener("click", () => stepZoom(1));
  select.addEventListener("change", () => setUserZoom(Number(select.value)));

  function getUserZoom() {
    return userZoom;
  }

  function setUserZoom(value) {
    const nextZoom = normalizeZoom(value, levels);
    if (nextZoom === userZoom) {
      syncControls();
      return userZoom;
    }
    userZoom = nextZoom;
    syncControls();
    onChange(userZoom);
    return userZoom;
  }

  function setBusy(nextBusy) {
    busy = Boolean(nextBusy);
    syncControls();
  }

  function getRenderScale(fitScale) {
    return fitScale * userZoom;
  }

  function stepZoom(direction) {
    const currentIndex = levels.indexOf(userZoom);
    const fallbackIndex = nearestLevelIndex(userZoom, levels);
    const nextIndex = Math.min(Math.max((currentIndex >= 0 ? currentIndex : fallbackIndex) + direction, 0), levels.length - 1);
    setUserZoom(levels[nextIndex]);
  }

  function populateSelect() {
    select.replaceChildren();
    for (const level of levels) {
      const option = document.createElement("option");
      option.value = String(level);
      option.textContent = `${Math.round(level * 100)}%`;
      select.append(option);
    }
  }

  function syncControls() {
    setValue(select, String(userZoom));
    setDisabled(select, busy);
    setDisabled(zoomOutButton, busy || userZoom <= levels[0]);
    setDisabled(zoomInButton, busy || userZoom >= levels[levels.length - 1]);
  }

  return {
    getUserZoom,
    setUserZoom,
    setBusy,
    getRenderScale
  };
}

export function normalizeZoom(value, levels = PDF_ZOOM_LEVELS) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return 1;
  }
  return levels[nearestLevelIndex(numeric, levels)];
}

function nearestLevelIndex(value, levels) {
  return levels.reduce((bestIndex, level, index) => {
    return Math.abs(level - value) < Math.abs(levels[bestIndex] - value) ? index : bestIndex;
  }, 0);
}

function requireElement(element, name) {
  if (!element) {
    throw new Error(`Missing PDF zoom element: ${name}`);
  }
}

function setValue(element, value) {
  const nextValue = String(value ?? "");
  if (element.value !== nextValue) {
    element.value = nextValue;
  }
}

function setDisabled(element, disabled) {
  const nextDisabled = Boolean(disabled);
  if (element.disabled !== nextDisabled) {
    element.disabled = nextDisabled;
  }
}
