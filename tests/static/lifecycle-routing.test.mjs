import assert from "node:assert/strict";

const calls = [];
const tabs = new Map();
const sessionStore = new Map();
let messageListener = null;
let pendingOpenResolve = null;

globalThis.chrome = {
  action: {
    onClicked: {
      addListener() {}
    }
  },
  runtime: {
    getURL(path) {
      return `chrome-extension://glossara/${path}`;
    },
    onMessage: {
      addListener(listener) {
        messageListener = listener;
      }
    }
  },
  sidePanel: {
    async setOptions() {},
    async setPanelBehavior() {},
    open({ tabId }) {
      calls.push(`sidePanel.open:${tabId}`);
      return new Promise((resolve) => {
        pendingOpenResolve = resolve;
      });
    },
    async close({ tabId, windowId }) {
      calls.push(Number.isInteger(tabId) ? `sidePanel.close:${tabId}` : `sidePanel.closeWindow:${windowId}`);
    }
  },
  storage: {
    session: {
      async get(key) {
        if (key === null) {
          return Object.fromEntries(sessionStore);
        }
        return { [key]: sessionStore.get(key) };
      },
      async set(values) {
        calls.push("storage.session.set");
        for (const [key, value] of Object.entries(values)) {
          sessionStore.set(key, value);
        }
      },
      async remove(key) {
        calls.push(`storage.session.remove:${key}`);
        sessionStore.delete(key);
      }
    }
  },
  scripting: {
    async executeScript() {
      calls.push("scripting.executeScript");
    }
  },
  tabs: {
    onCreated: { addListener() {} },
    onUpdated: { addListener() {} },
    onActivated: { addListener() {} },
    onRemoved: { addListener() {} },
    async query() {
      return [...tabs.values()];
    },
    async get(tabId) {
      const tab = tabs.get(tabId);
      if (!tab) {
        throw new Error(`Missing tab ${tabId}`);
      }
      return tab;
    },
    async update(tabId, update) {
      calls.push(`tabs.update:${tabId}:${update.url}`);
      const current = tabs.get(tabId) || { id: tabId };
      tabs.set(tabId, { ...current, ...update });
      return tabs.get(tabId);
    },
    async sendMessage(tabId, message) {
      calls.push(`tabs.sendMessage:${tabId}:${message.type}`);
      return { ok: true };
    },
    async captureVisibleTab() {
      return "data:image/png;base64,test";
    }
  }
};

const { createSession } = await import("../../src/core/session-model.js");
const { saveSession } = await import("../../src/background/tab-sessions.js");
const { handleActionClick, bootstrapTab } = await import("../../src/background/side-panel-lifecycle.js");
const { initializeMessageRouter } = await import("../../src/background/chrome-messaging.js");

tabs.set(11, {
  id: 11,
  windowId: 1,
  url: "https://example.com/paper.pdf"
});
handleActionClick(tabs.get(11));
assert.equal(calls[0], "sidePanel.open:11");
assert.equal(calls.some((call) => call.startsWith("tabs.update:11:")), false);
pendingOpenResolve();
await flushTasks();
assert.equal(
  calls.includes("tabs.update:11:chrome-extension://glossara/src/viewer/viewer.html?tabId=11&file=https%3A%2F%2Fexample.com%2Fpaper.pdf"),
  true
);

const viewerUrl = "chrome-extension://glossara/src/viewer/viewer.html?tabId=12&file=https%3A%2F%2Fexample.com%2Foriginal.pdf";
tabs.set(12, {
  id: 12,
  windowId: 1,
  url: viewerUrl
});
handleActionClick(tabs.get(12));
await flushTasks();
assert.equal(calls.includes("tabs.update:12:https://example.com/original.pdf"), true);
assert.equal(calls.includes("sidePanel.close:12"), true);

tabs.set(13, {
  id: 13,
  windowId: 1,
  url: "chrome-extension://glossara/src/viewer/viewer.html?tabId=13&file=https%3A%2F%2Fexample.com%2Fboot.pdf"
});
const bootstrapped = await bootstrapTab(13);
assert.equal(bootstrapped.mode, "pdf");
assert.equal(bootstrapped.originalUrl, "https://example.com/boot.pdf");

initializeMessageRouter();
await saveSession(createSession({ tabId: 21, mode: "web", sessionId: "capture-token" }));
const response = await sendRuntimeMessage(
  {
    type: "web.selectionChanged",
    token: "capture-token",
    text: "selected text"
  },
  {
    tab: {
      id: 21
    }
  }
);
assert.equal(response.ok, true);
assert.equal(response.data.sourceText, "selected text");

console.log("lifecycle routing ok");

function sendRuntimeMessage(message, sender) {
  return new Promise((resolve) => {
    messageListener(message, sender, resolve);
  });
}

function flushTasks() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
