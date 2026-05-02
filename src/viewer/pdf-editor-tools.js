import { AnnotationEditorType } from "../vendor/pdfjs/pdf.mjs";

export const PDF_EDITOR_TOOLS = Object.freeze({
  NONE: AnnotationEditorType.NONE,
  FREETEXT: AnnotationEditorType.FREETEXT,
  HIGHLIGHT: AnnotationEditorType.HIGHLIGHT,
  INK: AnnotationEditorType.INK,
  COMMENT: "comment",
  ERASER: "eraser"
});

export const HIGHLIGHT_COLORS = "yellow=#fff066,green=#7ee787,blue=#a7cdfa,pink=#ffb3d1,red=#ff7b72";

export const EDITOR_ELEMENT_SELECTOR = ".freeTextEditor, .highlightEditor, .inkEditor, .stampEditor";

export function editorToolName(mode) {
  if (mode === AnnotationEditorType.NONE) {
    return "select";
  }
  if (mode === AnnotationEditorType.FREETEXT) {
    return "freetext";
  }
  if (mode === AnnotationEditorType.HIGHLIGHT) {
    return "highlight";
  }
  if (mode === AnnotationEditorType.INK) {
    return "ink";
  }
  if (mode === PDF_EDITOR_TOOLS.COMMENT) {
    return "comment";
  }
  if (mode === PDF_EDITOR_TOOLS.ERASER) {
    return "eraser";
  }
  return String(mode || "");
}

export function pdfModeForTool(mode) {
  if (mode === PDF_EDITOR_TOOLS.ERASER || mode === PDF_EDITOR_TOOLS.COMMENT) {
    return AnnotationEditorType.FREETEXT;
  }
  return mode;
}

export function isEditingTool(mode) {
  return mode !== AnnotationEditorType.NONE;
}
