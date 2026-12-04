import crypto from 'node:crypto';

export const VIEWER_COOKIE_NAME = 'liveweb_viewer';

/**
 * Compares two strings in constant time when lengths match.
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
export function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Parses an HTTP Cookie header into key/value pairs.
 * @param {string | undefined} cookieHeader
 * @returns {Record<string, string>}
 */
export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

/**
 * Verifies an HTTP Authorization Bearer token using constant-time comparison.
 * @param {string | undefined} authHeader
 * @param {string} expectedToken
 * @returns {boolean}
 */
export function verifyBearerToken(authHeader, expectedToken) {
  if (typeof authHeader !== 'string' || !expectedToken) return false;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) return false;
  return constantTimeEqual(match[1].trim(), expectedToken);
}

function computeViewerDigest(passcode, secret) {
  return crypto.createHmac('sha256', secret).update(`viewer:${passcode}`).digest('hex');
}

/**
 * Generates a signed Set-Cookie header value for an unlocked viewer session.
 * @param {string} passcode
 * @param {string} secret
 * @param {number} [maxAgeSeconds]
 * @returns {string}
 */
export function signViewerCookie(passcode, secret, maxAgeSeconds = 60 * 60 * 24 * 7) {
  const token = computeViewerDigest(passcode, secret);
  return `${VIEWER_COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds}`;
}

/**
 * Verifies whether a request's Cookie header grants viewer access.
 * Always returns true when expectedPasscode is null/empty.
 * @param {string | undefined} cookieHeader
 * @param {string | null} expectedPasscode
 * @param {string} secret
 * @returns {boolean}
 */
export function verifyViewerCookie(cookieHeader, expectedPasscode, secret) {
  if (!expectedPasscode) return true;
  const cookies = parseCookies(cookieHeader);
  const actual = cookies[VIEWER_COOKIE_NAME];
  if (!actual) return false;
  const expected = computeViewerDigest(expectedPasscode, secret);
  return constantTimeEqual(actual, expected);
}
