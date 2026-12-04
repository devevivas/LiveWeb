/**
 * Fallback clipboard adapter for non-web React Native environments.
 * @returns {Promise<boolean>}
 */
export async function copyToClipboard() {
  return false;
}
