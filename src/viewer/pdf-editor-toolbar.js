export function createPdfEditorToolbarEnhancer({
  root,
  getCurrentFreeTextSize,
  labelFontSize,
  labelInkThickness,
  setFreeTextSize,
  setInkThickness
}) {
  function refresh() {
    enhanceFreeTextToolbars(root, {
      getCurrentFreeTextSize,
      labelFontSize,
      repositionToolbars,
      setFreeTextSize
    });
    enhanceInkToolbars(root, {
      labelInkThickness,
      repositionToolbars,
      setInkThickness
    });
    repositionToolbars();
  }

  function repositionToolbars() {
    positionVisibleEditorToolbars(root);
  }

  return {
    refresh,
    repositionToolbars,
    updateFreeTextSizeControls
  };
}

function enhanceFreeTextToolbars(root, { getCurrentFreeTextSize, labelFontSize, repositionToolbars, setFreeTextSize }) {
  for (const editor of root.querySelectorAll(".freeTextEditor")) {
    const toolbarButtons = editor.querySelector(".editToolbar .buttons");
    if (!toolbarButtons || toolbarButtons.querySelector(".glossara-editor-size")) {
      continue;
    }
    const input = document.createElement("input");
    input.className = "glossara-editor-size";
    input.type = "number";
    input.min = "4";
    input.max = "144";
    input.step = "1";
    input.value = String(Math.round(Number(editor.dataset.fontSize || getCurrentFreeTextSize() || 10)));
    input.title = labelFontSize;
    input.setAttribute("aria-label", labelFontSize);
    input.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
    });
    input.addEventListener("change", () => {
      const size = Number(input.value);
      if (!Number.isFinite(size) || size <= 0) {
        return;
      }
      editor.dataset.fontSize = String(size);
      setFreeTextSize(size);
      requestAnimationFrame(repositionToolbars);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") {
        return;
      }
      event.preventDefault();
      input.blur();
      const size = Number(input.value);
      if (Number.isFinite(size) && size > 0) {
        editor.dataset.fontSize = String(size);
        setFreeTextSize(size);
        requestAnimationFrame(repositionToolbars);
      }
    });
    const colorPicker = toolbarButtons.querySelector(".basicColorPicker");
    if (colorPicker) {
      colorPicker.after(toolbarDivider(), input);
    } else {
      toolbarButtons.prepend(input, toolbarDivider());
    }
  }
}

function enhanceInkToolbars(root, { labelInkThickness, repositionToolbars, setInkThickness }) {
  for (const editor of root.querySelectorAll(".inkEditor")) {
    const toolbarButtons = editor.querySelector(".editToolbar .buttons");
    if (!toolbarButtons || toolbarButtons.querySelector(".glossara-editor-thickness")) {
      continue;
    }
    const input = document.createElement("input");
    input.className = "glossara-editor-thickness";
    input.type = "number";
    input.min = "0.5";
    input.max = "24";
    input.step = "0.5";
    input.value = String(Number(editor.dataset.thickness || 1));
    input.title = labelInkThickness;
    input.setAttribute("aria-label", labelInkThickness);
    input.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
    });
    input.addEventListener("change", () => {
      const thickness = Number(input.value);
      if (!Number.isFinite(thickness) || thickness <= 0) {
        return;
      }
      editor.dataset.thickness = String(thickness);
      setInkThickness(thickness);
      requestAnimationFrame(repositionToolbars);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") {
        return;
      }
      event.preventDefault();
      input.blur();
      const thickness = Number(input.value);
      if (Number.isFinite(thickness) && thickness > 0) {
        editor.dataset.thickness = String(thickness);
        setInkThickness(thickness);
        requestAnimationFrame(repositionToolbars);
      }
    });
    const colorPicker = toolbarButtons.querySelector(".basicColorPicker");
    if (colorPicker) {
      colorPicker.after(toolbarDivider(), input);
    } else {
      toolbarButtons.prepend(input, toolbarDivider());
    }
  }
}

function toolbarDivider() {
  const divider = document.createElement("div");
  divider.className = "divider glossara-editor-divider";
  return divider;
}

function updateFreeTextSizeControls(params) {
  if (!Number.isFinite(params.freeTextSize)) {
    return;
  }
  for (const input of document.querySelectorAll(".glossara-editor-size")) {
    input.value = String(Math.round(params.freeTextSize));
  }
}

function positionVisibleEditorToolbars(root) {
  for (const editor of root.querySelectorAll(".freeTextEditor, .highlightEditor, .inkEditor")) {
    const toolbar = editor.querySelector(".editToolbar");
    if (!toolbar || toolbar.classList.contains("hidden")) {
      continue;
    }
    positionEditorToolbar(editor, toolbar);
  }
}

function positionEditorToolbar(editor, toolbar) {
  toolbar.classList.add("glossara-fixed-toolbar");
  toolbar.style.position = "fixed";
  toolbar.style.insetInlineEnd = "auto";
  toolbar.style.insetBlockStart = "auto";
  toolbar.style.right = "auto";
  toolbar.style.bottom = "auto";

  const margin = 6;
  const editorRect = editor.getBoundingClientRect();
  const toolbarRect = toolbar.getBoundingClientRect();
  const maxLeft = globalThis.innerWidth - toolbarRect.width - margin;
  const maxTop = globalThis.innerHeight - toolbarRect.height - margin;
  let left = editorRect.left;
  let top = editorRect.bottom + margin;
  if (top > maxTop) {
    top = editorRect.top - toolbarRect.height - margin;
  }
  toolbar.style.left = `${Math.max(margin, Math.min(left, maxLeft))}px`;
  toolbar.style.top = `${Math.max(margin, Math.min(top, maxTop))}px`;
}
