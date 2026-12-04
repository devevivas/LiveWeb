/**
 * Fallback SSE subscription adapter for non-web React Native environments.
 */
export function subscribeStreamEvents() {
  return () => {};
}
