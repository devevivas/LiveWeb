/**
 * Web Server-Sent Events (SSE) subscription adapter.
 * @param {string} url
 * @param {Record<string, (data: any) => void>} handlers
 */
export function subscribeStreamEvents(url, handlers) {
  if (typeof EventSource === 'undefined') {
    return () => {};
  }
  const es = new EventSource(url);
  const listeners = [];

  for (const [eventName, handler] of Object.entries(handlers)) {
    const fn = (ev) => {
      try {
        const parsed = ev.data ? JSON.parse(ev.data) : null;
        handler(parsed);
      } catch {
        // Ignore malformed SSE payload
      }
    };
    es.addEventListener(eventName, fn);
    listeners.push([eventName, fn]);
  }

  return () => {
    for (const [eventName, fn] of listeners) {
      es.removeEventListener(eventName, fn);
    }
    es.close();
  };
}
