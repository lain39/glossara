import assert from "node:assert/strict";

globalThis.DOMMatrix ||= class DOMMatrix {};
globalThis.ImageData ||= class ImageData {};
globalThis.Path2D ||= class Path2D {};

const { AnnotationEditorType } = await import("../../src/vendor/pdfjs/pdf.mjs");
const {
  PDF_EDITOR_TOOLS,
  editorToolName,
  isEditingTool,
  pdfModeForTool
} = await import("../../src/viewer/pdf-editor-tools.js");

assert.equal(editorToolName(PDF_EDITOR_TOOLS.NONE), "select");
assert.equal(editorToolName(PDF_EDITOR_TOOLS.FREETEXT), "freetext");
assert.equal(editorToolName(PDF_EDITOR_TOOLS.HIGHLIGHT), "highlight");
assert.equal(editorToolName(PDF_EDITOR_TOOLS.INK), "ink");
assert.equal(editorToolName(PDF_EDITOR_TOOLS.COMMENT), "comment");
assert.equal(editorToolName(PDF_EDITOR_TOOLS.ERASER), "eraser");

assert.equal(pdfModeForTool(PDF_EDITOR_TOOLS.COMMENT), AnnotationEditorType.FREETEXT);
assert.equal(pdfModeForTool(PDF_EDITOR_TOOLS.ERASER), AnnotationEditorType.FREETEXT);
assert.equal(pdfModeForTool(PDF_EDITOR_TOOLS.HIGHLIGHT), AnnotationEditorType.HIGHLIGHT);

assert.equal(isEditingTool(PDF_EDITOR_TOOLS.NONE), false);
assert.equal(isEditingTool(PDF_EDITOR_TOOLS.COMMENT), true);

console.log("pdf editor tools ok");
