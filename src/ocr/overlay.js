export function createOcrOverlay({ hint = "", labels = {}, onRun, onCancel } = {}) {
  let root = null;
  let region = null;
  let maskLayer = null;
  let toolbar = null;
  let status = null;
  let activePointer = null;
  let rect = null;
  let masks = [];

  function start() {
    destroy();
    root = document.createElement("div");
    root.className = "glossara-ocr-root";
    root.innerHTML = `
      <div class="glossara-ocr-shade"></div>
      <div class="glossara-ocr-hint"></div>
      <div class="glossara-ocr-toolbar">
        <span class="glossara-ocr-status"></span>
        <button class="glossara-ocr-tool" type="button" data-action="redraw"></button>
        <button class="glossara-ocr-tool" type="button" data-action="clear"></button>
        <button class="glossara-ocr-tool" type="button" data-action="cancel"></button>
        <button class="glossara-ocr-tool glossara-ocr-primary" type="button" data-action="run"></button>
      </div>
    `;
    root.querySelector(".glossara-ocr-hint").textContent = hint;
    root.querySelector('[data-action="redraw"]').textContent = label("redraw", "Redraw");
    root.querySelector('[data-action="clear"]').textContent = label("clearMasks", "Clear masks");
    root.querySelector('[data-action="cancel"]').textContent = label("cancel", "Cancel");
    root.querySelector('[data-action="run"]').textContent = label("runOcr", "Run OCR");
    toolbar = root.querySelector(".glossara-ocr-toolbar");
    status = root.querySelector(".glossara-ocr-status");
    injectStyles();
    document.documentElement.append(root);
    root.addEventListener("pointerdown", handlePointerDown);
    root.addEventListener("pointermove", handlePointerMove);
    root.addEventListener("pointerup", handlePointerUp);
    root.addEventListener("pointercancel", handlePointerUp);
    root.addEventListener("keydown", handleKeyDown);
    toolbar.addEventListener("click", handleToolbarClick);
    root.tabIndex = -1;
    root.focus();
    updateToolbar(false);
  }

  function run({ notify = true } = {}) {
    if (!rect) {
      return null;
    }
    const payload = {
      rect: clampRect(rect),
      masks: masks.map(clampRect),
      viewport: {
        width: globalThis.innerWidth,
        height: globalThis.innerHeight
      },
      dpr: globalThis.devicePixelRatio || 1
    };
    if (notify) {
      onRun?.(payload);
    }
    destroy();
    return payload;
  }

  function clearMasks() {
    masks = [];
    renderRegion();
  }

  function redrawRegion() {
    rect = null;
    masks = [];
    renderRegion();
  }

  function destroy() {
    root?.remove();
    root = null;
    region = null;
    maskLayer = null;
    toolbar = null;
    status = null;
    activePointer = null;
    rect = null;
    masks = [];
  }

  function handlePointerDown(event) {
    if (event.button !== 0) {
      return;
    }
    if (event.target.closest?.(".glossara-ocr-toolbar, .glossara-ocr-hint")) {
      return;
    }
    event.preventDefault();
    root.setPointerCapture(event.pointerId);
    const point = pointerPoint(event);
    const handle = event.target.dataset?.handle;
    if (handle && rect) {
      activePointer = { type: "resize", handle, start: point, originalRect: { ...rect } };
      return;
    }
    if (rect && event.target.closest?.(".glossara-ocr-region")) {
      activePointer = { type: "mask", start: point };
      return;
    }
    activePointer = { type: "create", start: point };
    rect = { left: point.x, top: point.y, width: 0, height: 0 };
    masks = [];
    renderRegion();
  }

  function handlePointerMove(event) {
    if (!activePointer) {
      return;
    }
    event.preventDefault();
    const point = pointerPoint(event);
    if (activePointer.type === "create") {
      rect = rectFromPoints(activePointer.start, point);
      renderRegion();
    } else if (activePointer.type === "resize") {
      rect = resizeRect(activePointer.originalRect, activePointer.handle, point);
      renderRegion();
    } else if (activePointer.type === "mask") {
      const mask = rectFromPoints(activePointer.start, point);
      renderRegion(mask);
    }
  }

  function handlePointerUp(event) {
    if (!activePointer) {
      return;
    }
    if (activePointer.type === "mask") {
      const mask = clampMaskRect(clampRect(rectFromPoints(activePointer.start, pointerPoint(event))), clampRect(rect));
      if (mask.width > 4 && mask.height > 4) {
        masks.push(mask);
      }
    }
    activePointer = null;
    renderRegion();
  }

  function handleToolbarClick(event) {
    const action = event.target.closest?.("[data-action]")?.dataset?.action;
    if (!action) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (action === "run") {
      run();
    } else if (action === "redraw") {
      redrawRegion();
    } else if (action === "clear") {
      clearMasks();
    } else if (action === "cancel") {
      onCancel?.();
      destroy();
    }
  }

  function handleKeyDown(event) {
    if (event.key === "Escape") {
      onCancel?.();
      destroy();
    }
    if (event.key === "Enter") {
      run();
    }
  }

  function renderRegion(previewMask = null) {
    region?.remove();
    if (!root || !rect) {
      updateToolbar(false);
      return;
    }
    const visibleRect = clampRect(rect);
    region = document.createElement("div");
    region.className = "glossara-ocr-region";
    Object.assign(region.style, {
      left: `${visibleRect.left}px`,
      top: `${visibleRect.top}px`,
      width: `${visibleRect.width}px`,
      height: `${visibleRect.height}px`
    });

    maskLayer = document.createElement("div");
    maskLayer.className = "glossara-ocr-mask-layer";
    region.append(maskLayer);

    for (const mask of [...masks, previewMask].filter(Boolean).map((mask) => clampMaskRect(mask, visibleRect))) {
      const maskElement = document.createElement("div");
      maskElement.className = "glossara-ocr-mask";
      Object.assign(maskElement.style, {
        left: `${mask.left - visibleRect.left}px`,
        top: `${mask.top - visibleRect.top}px`,
        width: `${mask.width}px`,
        height: `${mask.height}px`
      });
      maskLayer.append(maskElement);
    }

    for (const handle of ["nw", "n", "ne", "e", "se", "s", "sw", "w"]) {
      const handleElement = document.createElement("div");
      handleElement.className = `glossara-ocr-handle glossara-ocr-handle-${handle}`;
      handleElement.dataset.handle = handle;
      region.append(handleElement);
    }
    root.append(region);
    updateToolbar(true);
  }

  function updateToolbar(hasRegion) {
    if (toolbar) {
      toolbar.classList.toggle("is-visible", hasRegion);
    }
    if (status) {
      status.textContent = hasRegion ? label("maskUnwanted", "Mask unwanted parts") : label("selectRegion", "Select region");
    }
  }

  function label(key, fallback) {
    return labels[key] || fallback;
  }

  return {
    start,
    run,
    clearMasks,
    redrawRegion,
    destroy
  };
}

function pointerPoint(event) {
  return { x: event.clientX, y: event.clientY };
}

function rectFromPoints(a, b) {
  const left = Math.min(a.x, b.x);
  const top = Math.min(a.y, b.y);
  return {
    left,
    top,
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y)
  };
}

function resizeRect(original, handle, point) {
  const right = original.left + original.width;
  const bottom = original.top + original.height;
  const next = {
    left: handle.includes("w") ? point.x : original.left,
    top: handle.includes("n") ? point.y : original.top,
    right: handle.includes("e") ? point.x : right,
    bottom: handle.includes("s") ? point.y : bottom
  };
  return rectFromPoints({ x: next.left, y: next.top }, { x: next.right, y: next.bottom });
}

function clampRect(input) {
  const rawLeft = input.left;
  const rawTop = input.top;
  const rawRight = input.left + input.width;
  const rawBottom = input.top + input.height;
  const left = Math.min(Math.max(rawLeft, 0), globalThis.innerWidth);
  const top = Math.min(Math.max(rawTop, 0), globalThis.innerHeight);
  const right = Math.min(Math.max(rawRight, 0), globalThis.innerWidth);
  const bottom = Math.min(Math.max(rawBottom, 0), globalThis.innerHeight);
  return {
    left,
    top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top)
  };
}

function clampMaskRect(mask, base) {
  const left = Math.max(mask.left, base.left);
  const top = Math.max(mask.top, base.top);
  const right = Math.min(mask.left + mask.width, base.left + base.width);
  const bottom = Math.min(mask.top + mask.height, base.top + base.height);
  return {
    left,
    top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top)
  };
}

function injectStyles() {
  if (document.getElementById("glossara-ocr-style")) {
    return;
  }
  const style = document.createElement("style");
  style.id = "glossara-ocr-style";
  style.textContent = `
	    .glossara-ocr-root {
	      position: fixed;
	      inset: 0;
	      z-index: 2147483647;
	      cursor: crosshair;
	      user-select: none;
	      font-family: "Segoe UI", sans-serif;
	    }
	    .glossara-ocr-shade {
	      position: absolute;
	      inset: 0;
	      z-index: 0;
	      background: rgba(10, 16, 22, 0.45);
	      pointer-events: none;
	    }
	    .glossara-ocr-hint {
	      position: fixed;
	      z-index: 20;
	      left: 18px;
	      bottom: 18px;
	      max-width: min(520px, calc(100vw - 36px));
	      border: 1px solid rgba(255, 255, 255, 0.16);
	      border-radius: 12px;
	      color: #e8eaed;
	      background: rgba(32, 33, 36, 0.96);
	      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35);
	      padding: 10px 12px;
	      font: 13px/1.4 "Segoe UI", sans-serif;
	      pointer-events: none;
	    }
	    .glossara-ocr-toolbar {
	      position: fixed;
	      z-index: 20;
	      top: 18px;
	      right: 18px;
	      display: none;
	      align-items: center;
	      gap: 8px;
	      border: 1px solid rgba(255, 255, 255, 0.16);
	      border-radius: 14px;
	      background: rgba(32, 33, 36, 0.96);
	      box-shadow: 0 12px 30px rgba(0, 0, 0, 0.35);
	      padding: 10px;
	    }
	    .glossara-ocr-toolbar.is-visible {
	      display: flex;
	    }
	    .glossara-ocr-status {
	      color: #e8eaed;
	      font: 13px/1.4 "Segoe UI", sans-serif;
	      white-space: nowrap;
	    }
	    .glossara-ocr-tool {
	      appearance: none;
	      border: 1px solid rgba(255, 255, 255, 0.16);
	      border-radius: 8px;
	      color: #e8eaed;
	      background: rgba(255, 255, 255, 0.08);
	      padding: 7px 10px;
	      font: 12px/1 "Segoe UI", sans-serif;
	      cursor: pointer;
	    }
	    .glossara-ocr-tool:hover {
	      background: rgba(255, 255, 255, 0.14);
	    }
	    .glossara-ocr-primary {
	      border-color: #8ab4f8;
	      color: #101010;
	      background: #8ab4f8;
	    }
	    .glossara-ocr-primary:hover {
	      background: #aecbfa;
	    }
	    .glossara-ocr-region {
	      position: absolute;
	      z-index: 10;
	      border: 0;
	      background: transparent;
	      box-shadow: 0 0 0 9999px rgba(10, 16, 22, 0.45);
	      cursor: crosshair;
	    }
	    .glossara-ocr-region::after {
	      position: absolute;
	      inset: 0;
	      z-index: 3;
	      border: 2px solid #8ab4f8;
	      content: "";
	      pointer-events: none;
	    }
	    .glossara-ocr-mask-layer,
	    .glossara-ocr-mask {
	      position: absolute;
	    }
	    .glossara-ocr-mask-layer {
	      inset: 0;
	      z-index: 1;
	      overflow: hidden;
	    }
		    .glossara-ocr-mask {
		      background: rgba(0, 0, 0, 0.86);
		      box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.16) inset;
		    }
		    .glossara-ocr-handle {
		      position: absolute;
		      z-index: 4;
		      border: 2px solid #1a73e8;
		      border-radius: 999px;
		      background: #e8f0fe;
		      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
		    }
		    .glossara-ocr-handle-n,
		    .glossara-ocr-handle-s {
		      width: 42px;
		      height: 8px;
		    }
		    .glossara-ocr-handle-e,
		    .glossara-ocr-handle-w {
		      width: 8px;
		      height: 42px;
		    }
		    .glossara-ocr-handle-nw,
		    .glossara-ocr-handle-ne,
		    .glossara-ocr-handle-se,
		    .glossara-ocr-handle-sw {
		      width: 12px;
		      height: 12px;
		    }
		    .glossara-ocr-handle-nw { left: -7px; top: -7px; cursor: nwse-resize; }
		    .glossara-ocr-handle-n { left: 50%; top: -5px; transform: translateX(-50%); cursor: ns-resize; }
		    .glossara-ocr-handle-ne { right: -7px; top: -7px; cursor: nesw-resize; }
		    .glossara-ocr-handle-e { right: -5px; top: 50%; transform: translateY(-50%); cursor: ew-resize; }
		    .glossara-ocr-handle-se { right: -7px; bottom: -7px; cursor: nwse-resize; }
		    .glossara-ocr-handle-s { left: 50%; bottom: -5px; transform: translateX(-50%); cursor: ns-resize; }
		    .glossara-ocr-handle-sw { left: -7px; bottom: -7px; cursor: nesw-resize; }
		    .glossara-ocr-handle-w { left: -5px; top: 50%; transform: translateY(-50%); cursor: ew-resize; }
	  `;
  document.head.append(style);
}
