/**
 * Web clipboard adapter.
 * @param {string} value
 * @returns {Promise<boolean>}
 */
export async function copyToClipboard(value) {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // Ignore clipboard rejections on non-HTTPS origins
  }
  return false;
}
