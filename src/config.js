import crypto from 'node:crypto';
import path from 'node:path';

const STREAM_KEY_RE = /^[A-Za-z0-9_-]{3,64}$/;

/**
 * Parses and validates a TCP port number from an environment value.
 * @param {string | undefined} raw
 * @param {number} fallback
 * @param {boolean} allowZero
 * @returns {number}
 */
function parsePort(raw, fallback, allowZero = false) {
  if (raw === undefined || raw === '') return fallback;
  if (!/^\d+$/.test(raw.trim())) {
    throw new Error(`Invalid port: ${raw}`);
  }
  const num = Number(raw.trim());
  const min = allowZero ? 0 : 1;
  if (!Number.isInteger(num) || num < min || num > 65535) {
    throw new Error(`Invalid port: ${raw}`);
  }
  return num;
}

/**
 * Parses a positive integer configuration setting.
 * @param {string | undefined} raw
 * @param {number} fallback
 * @param {string} name
 * @returns {number}
 */
function parsePositiveInt(raw, fallback, name) {
  if (raw === undefined || raw === '') return fallback;
  if (!/^\d+$/.test(raw.trim())) {
    throw new Error(`Invalid ${name}: ${raw}`);
  }
  const num = Number(raw.trim());
  if (!Number.isInteger(num) || num < 1) {
    throw new Error(`Invalid ${name}: ${raw}`);
  }
  return num;
}

/**
 * Loads and validates runtime configuration from environment variables.
 * @param {Record<string, string | undefined>} [env]
 * @param {string} [cwd]
 */
export function loadConfig(env = process.env, cwd = process.cwd()) {
  const httpPort = parsePort(env.PORT, 3000, true);
  const rtmpPort = parsePort(env.RTMP_PORT, 1935, false);

  const streamKey = (env.STREAM_KEY ?? 'obs-stream').trim();
  if (!STREAM_KEY_RE.test(streamKey)) {
    throw new Error('Invalid STREAM_KEY: must be 3-64 alphanumeric, underscore, or dash characters');
  }

  const abrMode = (env.ABR_MODE ?? 'auto').trim();
  if (abrMode !== 'auto' && abrMode !== 'passthrough') {
    throw new Error(`Invalid ABR_MODE: ${abrMode}`);
  }

  const defaultEncoder = process.platform === 'darwin' ? 'h264_videotoolbox' : 'libx264';
  const videoEncoder = (env.VIDEO_ENCODER ?? defaultEncoder).trim() || defaultEncoder;

  const adminToken = (env.ADMIN_TOKEN ?? '').trim() || crypto.randomBytes(16).toString('hex');
  const cookieSecret = (env.COOKIE_SECRET ?? '').trim() || crypto.randomBytes(32).toString('hex');
  const viewerPasscode = (env.VIEWER_PASSCODE ?? '').trim() || null;

  return {
    httpPort,
    rtmpPort,
    httpHost: (env.HOST ?? '0.0.0.0').trim() || '0.0.0.0',
    rtmpHost: (env.RTMP_HOST ?? '0.0.0.0').trim() || '0.0.0.0',
    streamKey,
    adminToken,
    viewerPasscode,
    cookieSecret,
    abrMode,
    videoEncoder,
    streamDir: path.resolve(cwd, (env.STREAM_DIR ?? '.streams').trim() || '.streams'),
    streamTitle: (env.STREAM_TITLE ?? 'Live OBS Broadcast').trim() || 'Live OBS Broadcast',
    streamSubtitle: (env.STREAM_SUBTITLE ?? 'Streaming directly from OBS Studio').trim(),
    ffmpegPath: (env.FFMPEG_PATH ?? 'ffmpeg').trim() || 'ffmpeg',
    hlsSegmentSeconds: parsePositiveInt(env.HLS_SEGMENT_SECONDS, 2, 'HLS_SEGMENT_SECONDS'),
    hlsListSize: parsePositiveInt(env.HLS_LIST_SIZE, 6, 'HLS_LIST_SIZE'),
    chatMaxHistory: parsePositiveInt(env.CHAT_MAX_HISTORY, 100, 'CHAT_MAX_HISTORY'),
    chatRateLimitMs: parsePositiveInt(env.CHAT_RATE_LIMIT_MS, 1500, 'CHAT_RATE_LIMIT_MS'),
  };
}
