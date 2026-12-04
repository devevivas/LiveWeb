/**
 * Fallback browser adapter for non-web React Native environments.
 */
let currentPath = '/';
const pathListeners = new Set();

export function normalizeRoutePath(pathname) {
  if (!pathname || pathname === '/') return '/';
  return pathname.replace(/\/+$/, '') || '/';
}

export function setPageTitle() {}

export function getCurrentPath() {
  return currentPath;
}

export function navigateToPath(nextPath) {
  currentPath = normalizeRoutePath(nextPath);
  for (const listener of pathListeners) {
    listener(currentPath);
  }
}

export function subscribeToPath(listener) {
  pathListeners.add(listener);
  return () => pathListeners.delete(listener);
}

export async function toggleElementFullscreen() {}

export function subscribeFullscreenChange() {
  return () => {};
}

export function subscribeKeyboardShortcuts() {
  return () => {};
}
