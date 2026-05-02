# Development Notes

## Structure

```text
src/background/  Chrome lifecycle, side panel, session routing, OCR/translation commands
src/core/        Settings schema, session model, commands, API client, shared pure logic
src/content/     Web page selection and OCR content bridge
src/sidepanel/   Translation side panel UI
src/viewer/      Custom PDF viewer, search, navigation, shortcuts, editing
src/ocr/         Shared OCR selection overlay and image cropping
src/options/     Extension settings page
src/ui/          Shared i18n, icons, theme tokens
src/vendor/      Vendored PDF.js build
tests/static/    Static module tests
docs/            Long-lived maintenance notes
```

## Key Design Rules

- Session state is per tab and stored through `chrome.storage.session`; in-memory state is only a cache.
- The side panel binds to the tab that opened it. Later tab switches must not rebind commands to another tab.
- Closing the side panel, clicking the extension action while open, or closing PDF mode all use the same close path.
- PDF mode is an independent viewer app, not a content-script patch over Chrome's PDF viewer.
- OCR overlay is shared by web and PDF flows.
- Settings defaults live in `src/core/settings-schema.js`; request construction lives in `src/core/responses-api.js`.
- Vendored PDF.js changes must be documented in `docs/pdfjs-patches.md`.

## Validation

Run from this directory:

```bash
git diff --check
for f in tests/static/*.test.mjs; do node "$f" || exit 1; done
```

Chrome extension behavior still needs manual browser smoke testing after lifecycle, PDF viewer, OCR, or download changes.

## Related Documents

- `docs/lifecycle.md`: side panel and per-tab session lifecycle rules.
- `docs/pdfjs-patches.md`: local PDF.js vendor patches.
