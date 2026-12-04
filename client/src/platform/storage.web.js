/**
 * Web storage adapter wrapping localStorage and sessionStorage safely.
 */
function getStore(scope) {
  if (typeof window === 'undefined') return null;
  return scope === 'session' ? window.sessionStorage : window.localStorage;
}

export function readStorage(key, scope = 'local') {
  try {
    return getStore(scope)?.getItem(key) || '';
  } catch {
    return '';
  }
}

export function writeStorage(key, value, scope = 'local') {
  try {
    const store = getStore(scope);
    if (!store) return;
    if (value) {
      store.setItem(key, value);
    } else {
      store.removeItem(key);
    }
  } catch {
    // Ignore restricted storage environments
  }
}
