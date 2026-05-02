# Side Panel Lifecycle

Glossara uses Chrome's tab-specific side panel model.

## Rules

- Every normal tab is registered with `sidePanel.setOptions({ tabId, path, enabled: true })`.
- Clicking the extension action toggles Glossara for the clicked tab.
- Opening writes the current tab session into memory before `sidePanel.open({ tabId })`, then persists it.
- Closing the panel, clicking the action while open, or clicking the action on the PDF viewer all call the same `closePlugin(tabId)` path.
- The side panel page binds to the active tab at startup and sends `bootstrapTab`.
- `bootstrapTab` returns the bound tab's existing session or creates exactly one for that tab.
- If the bound tab is already the extension PDF viewer, `bootstrapTab` creates a PDF session from the viewer URL instead of treating it as a web page.
- PDF restore does not depend only on session state; closing can recover the original file from the current viewer URL.
- Side panel commands and polling always use the bound startup tab, not the browser's later active tab.
- `pagehide` from the side panel is treated as closing the bound tab session.

## Do Not Add

- Global active-session singletons.
- Tab-switch close logic.
- `panelVisible`.
- "Hidden but still open" plugin state.
- Disable-on-tab-switch behavior.

Those are separate lifecycle models and conflict with Chrome's tab-specific side panel behavior.
