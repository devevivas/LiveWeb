/**
 * Fallback in-memory storage adapter for non-web React Native environments.
 */
const memoryStore = new Map();

export function readStorage(key, scope = 'local') {
  return memoryStore.get(`${scope}:${key}`) || '';
}

export function writeStorage(key, value, scope = 'local') {
  const composite = `${scope}:${key}`;
  if (value) {
    memoryStore.set(composite, value);
  } else {
    memoryStore.delete(composite);
  }
}
