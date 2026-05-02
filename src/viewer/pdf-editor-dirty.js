export function createPdfEditorDirtyTracker({
  annotationStorage,
  container,
  viewer,
  getMode,
  isEditingMode,
  onChange = () => {},
  onCommittedChange = () => {}
}) {
  let hasUnsavedChanges = false;
  let pointerDownGeometry = null;
  const previousOnSetModified = annotationStorage.onSetModified;
  const previousOnResetModified = annotationStorage.onResetModified;

  annotationStorage.onSetModified = () => {
    // PDF.js writes storage while materializing existing annotations; only committed serializable data is dirty.
    syncCommitted();
    onCommittedChange();
    previousOnSetModified?.call(annotationStorage);
  };
  annotationStorage.onResetModified = () => {
    syncCommitted();
    onCommittedChange();
    previousOnResetModified?.call(annotationStorage);
  };

  container.addEventListener("input", handleInput, true);
  container.addEventListener("change", handleChange, true);
  container.addEventListener("pointerdown", handlePointerDown, true);
  container.addEventListener("pointerup", handlePointerUp, true);

  function markUserEdited() {
    setUnsaved(true);
  }

  function syncCommitted() {
    setUnsaved(hasSerializableAnnotationChanges(annotationStorage));
  }

  function markSaved() {
    setUnsaved(false);
  }

  function setUnsaved(nextValue) {
    const nextHasUnsavedChanges = Boolean(nextValue);
    if (hasUnsavedChanges === nextHasUnsavedChanges) {
      return;
    }
    hasUnsavedChanges = nextHasUnsavedChanges;
    onChange(hasUnsavedChanges);
  }

  function handleInput(event) {
    if (!shouldTrackDomEdit(event.target)) {
      return;
    }
    markUserEdited();
  }

  function handleChange(event) {
    if (!shouldTrackDomEdit(event.target)) {
      return;
    }
    markUserEdited();
  }

  function handlePointerDown() {
    if (!isEditingMode(getMode())) {
      pointerDownGeometry = null;
      return;
    }
    pointerDownGeometry = selectedEditorGeometry(viewer);
  }

  function handlePointerUp() {
    if (!isEditingMode(getMode())) {
      pointerDownGeometry = null;
      return;
    }
    const pointerUpGeometry = selectedEditorGeometry(viewer);
    if (pointerDownGeometry && pointerUpGeometry && pointerDownGeometry !== pointerUpGeometry) {
      markUserEdited();
    }
    pointerDownGeometry = null;
  }

  function shouldTrackDomEdit(target) {
    return isEditingMode(getMode()) && Boolean(target?.closest?.(".annotationEditorLayer"));
  }

  function destroy() {
    container.removeEventListener("input", handleInput, true);
    container.removeEventListener("change", handleChange, true);
    container.removeEventListener("pointerdown", handlePointerDown, true);
    container.removeEventListener("pointerup", handlePointerUp, true);
    annotationStorage.onSetModified = previousOnSetModified;
    annotationStorage.onResetModified = previousOnResetModified;
  }

  return {
    markUserEdited,
    syncCommitted,
    markSaved,
    hasUnsavedChanges: () => hasUnsavedChanges,
    destroy
  };
}

export function hasSelectedEditor(root) {
  return Boolean(root.querySelector(".annotationEditorLayer .selectedEditor"));
}

export function isDirtyingEditorKey(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) {
    return false;
  }
  return ["Backspace", "Delete", "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key);
}

function hasSerializableAnnotationChanges(annotationStorage) {
  return Boolean(annotationStorage.serializable.map?.size);
}

function selectedEditorGeometry(root) {
  const editors = Array.from(root.querySelectorAll(".annotationEditorLayer .selectedEditor"));
  if (editors.length === 0) {
    return "";
  }
  return editors
    .map((editor) => {
      const { left, top, width, height } = editor.getBoundingClientRect();
      return [left, top, width, height].map((value) => value.toFixed(2)).join(",");
    })
    .join("|");
}
