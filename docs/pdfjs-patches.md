# PDF.js Local Patches

This project vendors PDF.js in `src/vendor/pdfjs/`. Keep local changes small and documented here so upgrades can reapply or remove them deliberately.

## `AnnotationEditor.addEditToolbar()` race guard

File: `src/vendor/pdfjs/pdf.mjs`

Reason: editor toolbars are created asynchronously. If an editor or page layer is removed while `addEditToolbar()` is awaiting a toolbar button, PDF.js may set `this._editToolbar` back to `null` through `removeEditToolbar()`. Continuing to call `this._editToolbar.addButton(...)` then throws `Cannot read properties of null (reading 'addButton')`.

Patch: keep the newly created toolbar in a local `editToolbar` variable and, after each async boundary and before later button additions, verify that `this._editToolbar` still points to the same instance. If it changed, return the current toolbar state instead of adding more buttons to a stale or removed toolbar.

Known trigger: enter PDF edit mode, scroll lazy-loaded pages in and out, and select/edit annotations while page/editor layers are being created or destroyed.
