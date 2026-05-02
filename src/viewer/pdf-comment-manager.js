export function createPdfCommentManager({
  labels = {},
  onChange = () => {}
} = {}) {
  const dialogElement = document.createElement("form");
  dialogElement.className = "pdf-comment-dialog";
  dialogElement.hidden = true;
  dialogElement.id = "commentPopup";
  dialogElement.setAttribute("role", "dialog");
  dialogElement.setAttribute("aria-label", labels.comment || "Comment");

  const textarea = document.createElement("textarea");
  textarea.className = "pdf-comment-input";
  textarea.rows = 4;
  textarea.placeholder = labels.commentPlaceholder || "";

  const actions = document.createElement("div");
  actions.className = "pdf-comment-actions";

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.className = "pdf-comment-button";
  cancelButton.textContent = labels.cancel || "Cancel";

  const saveButton = document.createElement("button");
  saveButton.type = "submit";
  saveButton.className = "pdf-comment-button pdf-comment-button-primary";
  saveButton.textContent = labels.commentSave || labels.save || "Save";

  actions.append(cancelButton, saveButton);
  dialogElement.append(textarea, actions);
  document.body.append(dialogElement);
  dialogElement.addEventListener("keydown", stopDialogKeyPropagation, true);
  dialogElement.addEventListener("keyup", stopDialogKeyPropagation, true);
  dialogElement.addEventListener("copy", stopDialogKeyPropagation, true);
  dialogElement.addEventListener("cut", stopDialogKeyPropagation, true);
  dialogElement.addEventListener("paste", stopDialogKeyPropagation, true);

  let activeTarget = null;
  let activeOptions = null;
  let activeUiManager = null;
  let fallbackUiManager = null;
  let popupElement = null;

  dialogElement.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!activeTarget) {
      hideDialog();
      return;
    }
    const text = textarea.value.trimEnd();
    saveComment(activeTarget, text, activeUiManager || fallbackUiManager, onChange);
    activeOptions?.onSave?.();
    activeTarget.focusCommentButton?.();
    hideDialog();
  });

  cancelButton.addEventListener("click", () => {
    activeOptions?.onCancel?.();
    hideDialog();
  });

  function showDialog(uiManager, target, posX, posY, options = {}) {
    destroyPopup();
    activeTarget = target;
    activeOptions = options;
    activeUiManager = uiManager;
    textarea.value = readCommentText(target);
    dialogElement.hidden = false;
    positionElement(dialogElement, posX, posY);
    requestAnimationFrame(() => {
      textarea.focus();
      textarea.select();
    });
  }

  function hideDialog() {
    dialogElement.hidden = true;
    activeTarget = null;
    activeOptions = null;
    activeUiManager = null;
  }

  function toggleCommentPopup(target, isSelected = false, visibility = undefined) {
    const shouldShow = visibility === undefined ? popupElement?.dataset.targetId !== target?.uid : Boolean(visibility);
    destroyPopup();
    target?.setCommentButtonStates?.({
      selected: Boolean(isSelected && shouldShow),
      hasPopup: shouldShow
    });
    if (!shouldShow || !target) {
      return;
    }
    const text = readCommentText(target);
    if (!text) {
      return;
    }
    popupElement = document.createElement("div");
    popupElement.className = "pdf-comment-popup";
    popupElement.dataset.targetId = target.uid || "";
    popupElement.textContent = text;
    document.body.append(popupElement);
    const rect = target.elementBeforePopup?.getBoundingClientRect?.() || target.div?.getBoundingClientRect?.();
    positionElement(popupElement, rect?.right || 0, rect?.bottom || 0);
  }

  function destroyPopup() {
    popupElement?.remove();
    popupElement = null;
  }

  function destroy() {
    destroyPopup();
    dialogElement.remove();
  }

  return {
    dialogElement,
    destroy,
    destroyPopup,
    hideSidebar() {},
    makeCommentColor: (color) => color || "",
    removeComments() {},
    setSidebarUiManager(uiManager) {
      fallbackUiManager = uiManager;
    },
    showDialog,
    showSidebar() {},
    toggleCommentPopup,
    updateComment() {},
    updatePopupColor() {}
  };
}

function saveComment(target, nextText, uiManager, onChange) {
  const previousText = readCommentText(target);
  if (previousText === nextText) {
    return;
  }

  const applyText = (text) => {
    target.comment = text;
  };
  const notify = () => {
    onChange({
      target,
      text: readCommentText(target)
    });
  };
  const commandTarget = typeof target?.addCommands === "function" ? target : uiManager;
  if (typeof commandTarget?.addCommands === "function") {
    commandTarget.addCommands({
      cmd: () => applyText(nextText),
      undo: () => applyText(previousText),
      post: notify,
      mustExec: true
    });
    notify();
    return;
  }

  applyText(nextText);
  notify();
}

function readCommentText(target) {
  const comment = target?.comment;
  if (typeof comment === "string") {
    return comment;
  }
  return comment?.contents || comment?.text || "";
}

function stopDialogKeyPropagation(event) {
  event.stopPropagation();
}

function positionElement(element, x, y) {
  const margin = 8;
  const rect = element.getBoundingClientRect();
  const left = Math.max(margin, Math.min(x, window.innerWidth - rect.width - margin));
  const top = Math.max(margin, Math.min(y, window.innerHeight - rect.height - margin));
  element.style.left = `${left}px`;
  element.style.top = `${top}px`;
}
