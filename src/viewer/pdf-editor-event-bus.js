export function createPdfEditorEventBus() {
  const listeners = new Map();

  function on(eventName, listener, options = {}) {
    const eventListeners = listeners.get(eventName) || new Set();
    eventListeners.add(listener);
    listeners.set(eventName, eventListeners);
    if (options.once) {
      const wrapped = (event) => {
        off(eventName, wrapped);
        listener(event);
      };
      eventListeners.delete(listener);
      eventListeners.add(wrapped);
      options.signal?.addEventListener("abort", () => off(eventName, wrapped), { once: true });
      return;
    }
    options.signal?.addEventListener("abort", () => off(eventName, listener), { once: true });
  }

  function off(eventName, listener) {
    listeners.get(eventName)?.delete(listener);
  }

  function dispatch(eventName, data = {}) {
    for (const listener of [...(listeners.get(eventName) || [])]) {
      listener(data);
    }
  }

  return {
    on,
    off,
    _on: on,
    _off: off,
    dispatch
  };
}
