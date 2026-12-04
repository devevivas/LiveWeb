import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { ValidationError, RateLimitError } from './store.js';
import { constantTimeEqual, signViewerCookie, verifyBearerToken, verifyViewerCookie } from './auth.js';

const MAX_JSON_BYTES = 16 * 1024;
const HLS_PATH_RE = /^\/(master\.m3u8|v\d+\/index\.m3u8|v\d+\/seg_\d+\.ts)$/;
const SPA_ROUTES = new Set(['/', '/obs', '/setup']);
const STATIC_MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

class PayloadTooLargeError extends Error {}
class InvalidJsonError extends Error {}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    ...extraHeaders,
  });
  res.end(body);
}

function sendText(res, statusCode, text) {
  res.writeHead(statusCode, {
    'content-type': 'text/plain; charset=utf-8',
    'x-content-type-options': 'nosniff',
  });
  res.end(text);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > MAX_JSON_BYTES) {
      throw new PayloadTooLargeError('Request body too large');
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new InvalidJsonError('Expected JSON object');
    }
    return parsed;
  } catch (err) {
    if (err instanceof InvalidJsonError) throw err;
    throw new InvalidJsonError('Malformed JSON body');
  }
}

function resolveClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress ?? 'unknown';
}

function getLocalRtmpUrls(rtmpPort) {
  const urls = [`rtmp://localhost:${rtmpPort}/live`];
  const interfaces = os.networkInterfaces();
  for (const entries of Object.values(interfaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`rtmp://${info.address}:${rtmpPort}/live`);
      }
    }
  }
  return [...new Set(urls)];
}

/**
 * Creates the HTTP, HLS, SSE, and admin API server.
 * @param {{ config: ReturnType<import('./config.js').loadConfig>, store: ReturnType<import('./store.js').createStreamStore>, publicDir: string, hlsJsPath: string }} options
 */
export function createAppServer({ config, store, publicDir, hlsJsPath }) {
  const sseClients = new Set();
  const resolvedStreamDir = path.resolve(config.streamDir);
  const resolvedPublicDir = path.resolve(publicDir);

  function broadcast(event, data) {
    const frame = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const res of sseClients) {
      if (!res.writableEnded) {
        res.write(frame);
      }
    }
  }

  function hasViewerAccess(req) {
    return (
      verifyViewerCookie(req.headers.cookie, config.viewerPasscode, config.cookieSecret) ||
      verifyBearerToken(req.headers.authorization, config.adminToken)
    );
  }

  async function handleStatic(req, res, filePath, contentType, cacheControl = 'no-cache') {
    try {
      const stat = await fs.stat(filePath);
      if (!stat.isFile()) {
        sendText(res, 404, 'Not found');
        return;
      }
      const content = await fs.readFile(filePath);
      res.writeHead(200, {
        'content-type': contentType,
        'content-length': content.length,
        'cache-control': cacheControl,
        'x-content-type-options': 'nosniff',
      });
      res.end(req.method === 'HEAD' ? undefined : content);
    } catch (err) {
      if (err.code === 'ENOENT') {
        sendText(res, 404, 'Not found');
        return;
      }
      sendText(res, 500, 'Failed to read asset');
    }
  }

  async function handlePublicAsset(req, res, pathname) {
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(pathname);
    } catch {
      sendText(res, 400, 'Invalid path encoding');
      return;
    }

    const normalizedRoute = decodedPath.length > 1 ? decodedPath.replace(/\/+$/, '') : decodedPath;
    const relPath = SPA_ROUTES.has(normalizedRoute)
      ? 'index.html'
      : decodedPath.replace(/^\/+/, '');
    if (!relPath) {
      sendText(res, 404, 'Not found');
      return;
    }

    const fullPath = path.resolve(resolvedPublicDir, relPath);
    if (!fullPath.startsWith(resolvedPublicDir + path.sep)) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = STATIC_MIME_TYPES[ext] ?? 'application/octet-stream';
    const cacheControl = relPath.startsWith('assets/')
      ? 'public, max-age=31536000, immutable'
      : 'no-cache';

    await handleStatic(req, res, fullPath, contentType, cacheControl);
  }

  async function handleHls(req, res, pathname) {
    if (!hasViewerAccess(req)) {
      sendJson(res, 401, { error: 'Passcode required', passcodeRequired: true });
      return;
    }

    let subPath;
    try {
      subPath = decodeURIComponent(pathname.slice('/hls'.length));
    } catch {
      sendText(res, 400, 'Invalid path encoding');
      return;
    }

    if (!HLS_PATH_RE.test(subPath)) {
      sendText(res, 404, 'Not found');
      return;
    }

    const fullPath = path.resolve(resolvedStreamDir, subPath.slice(1));
    if (!fullPath.startsWith(resolvedStreamDir + path.sep)) {
      sendText(res, 403, 'Forbidden');
      return;
    }

    const isManifest = fullPath.endsWith('.m3u8');
    try {
      const data = await fs.readFile(fullPath);
      res.writeHead(200, {
        'content-type': isManifest ? 'application/vnd.apple.mpegurl' : 'video/mp2t',
        'cache-control': isManifest ? 'no-store' : 'public, max-age=10',
        'x-content-type-options': 'nosniff',
      });
      res.end(data);
    } catch (err) {
      if (err.code === 'ENOENT') {
        sendText(res, 404, 'Stream segment not found');
        return;
      }
      sendText(res, 500, 'Failed to read stream file');
    }
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const pathname = url.pathname;
    const method = req.method ?? 'GET';

    if ((method === 'GET' || method === 'HEAD') && pathname === '/vendor/hls.min.js') {
      await handleStatic(req, res, hlsJsPath, 'application/javascript; charset=utf-8', 'public, max-age=86400');
      return;
    }

    if (
      (method === 'GET' || method === 'HEAD') &&
      !pathname.startsWith('/api/') &&
      !pathname.startsWith('/hls/')
    ) {
      await handlePublicAsset(req, res, pathname);
      return;
    }

    if (method === 'GET' && pathname.startsWith('/hls/')) {
      await handleHls(req, res, pathname);
      return;
    }

    if (method === 'POST' && pathname === '/api/auth') {
      try {
        const body = await readJsonBody(req);
        if (!config.viewerPasscode) {
          sendJson(res, 200, { ok: true, passcodeEnabled: false });
          return;
        }
        const candidate = typeof body.passcode === 'string' ? body.passcode : '';
        if (!constantTimeEqual(candidate, config.viewerPasscode)) {
          sendJson(res, 401, { error: 'Incorrect passcode' });
          return;
        }
        sendJson(
          res,
          200,
          { ok: true, passcodeEnabled: true },
          { 'set-cookie': signViewerCookie(config.viewerPasscode, config.cookieSecret) },
        );
      } catch (err) {
        if (err instanceof PayloadTooLargeError) {
          sendJson(res, 413, { error: err.message });
          return;
        }
        sendJson(res, 400, { error: err.message });
      }
      return;
    }

    if (method === 'GET' && pathname === '/api/status') {
      if (!hasViewerAccess(req)) {
        sendJson(res, 401, { error: 'Passcode required', passcodeRequired: true });
        return;
      }
      sendJson(res, 200, {
        stream: store.getSnapshot(),
        chat: store.getChatHistory(),
        obs: { rtmpPort: config.rtmpPort, app: 'live' },
        passcodeEnabled: Boolean(config.viewerPasscode),
      });
      return;
    }

    if (method === 'GET' && pathname === '/api/events') {
      if (!hasViewerAccess(req)) {
        sendJson(res, 401, { error: 'Passcode required', passcodeRequired: true });
        return;
      }
      res.writeHead(200, {
        'content-type': 'text/event-stream; charset=utf-8',
        'cache-control': 'no-store',
        connection: 'keep-alive',
        'x-accel-buffering': 'no',
      });
      sseClients.add(res);
      store.setViewerCount(sseClients.size);

      const initPayload = {
        stream: store.getSnapshot(),
        chat: store.getChatHistory(),
        obs: { rtmpPort: config.rtmpPort, app: 'live' },
        passcodeEnabled: Boolean(config.viewerPasscode),
      };
      res.write(`event: init\ndata: ${JSON.stringify(initPayload)}\n\n`);
      broadcast('status', store.getSnapshot());

      req.on('close', () => {
        sseClients.delete(res);
        store.setViewerCount(sseClients.size);
        broadcast('status', store.getSnapshot());
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/chat') {
      if (!hasViewerAccess(req)) {
        sendJson(res, 401, { error: 'Passcode required', passcodeRequired: true });
        return;
      }
      try {
        const body = await readJsonBody(req);
        const message = store.addChatMessage({
          author: body.author,
          text: body.text,
          clientKey: resolveClientIp(req),
        });
        broadcast('chat', message);
        sendJson(res, 201, message);
      } catch (err) {
        if (err instanceof PayloadTooLargeError) {
          sendJson(res, 413, { error: err.message });
          return;
        }
        if (err instanceof RateLimitError) {
          sendJson(res, 429, { error: err.message });
          return;
        }
        if (err instanceof ValidationError || err instanceof InvalidJsonError) {
          sendJson(res, 400, { error: err.message });
          return;
        }
        sendJson(res, 500, { error: 'Unexpected error' });
      }
      return;
    }

    if (pathname.startsWith('/api/admin/')) {
      if (!verifyBearerToken(req.headers.authorization, config.adminToken)) {
        sendJson(res, 401, { error: 'Invalid or missing admin token' });
        return;
      }

      if (method === 'GET' && pathname === '/api/admin/obs') {
        sendJson(res, 200, {
          rtmpUrls: getLocalRtmpUrls(config.rtmpPort),
          streamKey: config.streamKey,
          abrMode: config.abrMode,
          videoEncoder: config.videoEncoder,
          passcodeEnabled: Boolean(config.viewerPasscode),
        });
        return;
      }

      if (method === 'PATCH' && pathname === '/api/admin/meta') {
        try {
          const body = await readJsonBody(req);
          const patch = {};
          if ('title' in body) patch.title = body.title;
          if ('subtitle' in body) patch.subtitle = body.subtitle;
          const meta = store.updateMeta(patch);
          const snapshot = store.getSnapshot();
          broadcast('status', snapshot);
          sendJson(res, 200, meta);
        } catch (err) {
          if (err instanceof PayloadTooLargeError) {
            sendJson(res, 413, { error: err.message });
            return;
          }
          sendJson(res, 400, { error: err.message });
        }
        return;
      }

      if (method === 'DELETE' && pathname === '/api/admin/chat') {
        store.clearChat();
        broadcast('chat-clear', {});
        sendJson(res, 200, { ok: true });
        return;
      }

      if (method === 'DELETE' && pathname.startsWith('/api/admin/chat/')) {
        let id;
        try {
          id = decodeURIComponent(pathname.slice('/api/admin/chat/'.length));
        } catch {
          sendJson(res, 400, { error: 'Invalid message id' });
          return;
        }
        if (!id || !store.deleteChatMessage(id)) {
          sendJson(res, 404, { error: 'Message not found' });
          return;
        }
        broadcast('chat-delete', { id });
        sendJson(res, 200, { ok: true, id });
        return;
      }
    }

    sendText(res, 404, 'Not found');
  });

  const keepaliveTimer = setInterval(() => {
    for (const res of sseClients) {
      if (!res.writableEnded) {
        res.write(': keepalive\n\n');
      }
    }
  }, 25_000);
  keepaliveTimer.unref();

  return {
    server,
    broadcast,
    listen() {
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(config.httpPort, config.httpHost, () => {
          server.removeListener('error', reject);
          const addr = server.address();
          resolve({
            port: typeof addr === 'object' && addr ? addr.port : config.httpPort,
            host: config.httpHost,
          });
        });
      });
    },
    close() {
      clearInterval(keepaliveTimer);
      for (const res of sseClients) {
        if (!res.writableEnded) {
          res.end();
        }
      }
      sseClients.clear();
      return new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
      });
    },
  };
}
