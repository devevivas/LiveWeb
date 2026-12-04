/**
 * Formats a video height in pixels into a readable tier label.
 * @param {number | null | undefined} height
 * @returns {string}
 */
export function formatHeightLabel(height) {
  if (!height) return 'Source';
  if (height >= 2160) return `4K (${height}p)`;
  return `${height}p`;
}

/**
 * Formats an elapsed duration in milliseconds as HH:MM:SS.
 * @param {number} ms
 * @returns {string}
 */
export function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return `${hrs}:${mins}:${secs}`;
}

/**
 * Formats kilobits per second as Mbps with one decimal place.
 * @param {number | null | undefined} kbps
 * @returns {string}
 */
export function formatBitrateKbps(kbps) {
  if (!kbps) return '—';
  return `${(kbps / 1000).toFixed(1)} Mbps`;
}
