import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../src/config.js';
import { createStreamStore } from '../src/store.js';
import { createAppServer } from '../src/server.js';

async function setupServer(envOverrides = {}) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'obs-srv-'));
  const publicDir = path.join(tmpDir, 'public');
  const streamDir = path.join(tmpDir, 'streams');
  await fs.mkdir(publicDir, { recursive: true });
  await fs.mkdir(path.join(streamDir, 'v0'), { recursive: true });
  await fs.writeFile(path.join(publicDir, 'index.html'), '<h1>Live</h1>');
  await fs.writeFile(path.join(publicDir, 'styles.css'), 'body{}');
  await fs.writeFile(path.join(publicDir, 'app.js'), 'console.log(1);');
  await fs.writeFile(path.join(streamDir, 'master.m3u8'), '#EXTM3U');
  await fs.writeFile(path.join(streamDir, 'v0', 'index.m3u8'), '#EXTM3U');
  await fs.writeFile(path.join(streamDir, 'v0', 'seg_000001.ts'), 'tsdata');
  await fs.writeFile(path.join(tmpDir, 'hls.min.js'), '// hls');

  const config = loadConfig({
    PORT: '0',
    STREAM_DIR: streamDir,
    STREAM_KEY: 'obs-secret',
    ADMIN_TOKEN: 'adm-secret',
    ...envOverrides,
  }, tmpDir);
  const store = createStreamStore({
    title: config.streamTitle,
    subtitle: config.streamSubtitle,
    chatMaxHistory: 50,
    chatRateLimitMs: 500,
  });
  const app = createAppServer({ config, store, publicDir, hlsJsPath: path.join(tmpDir, 'hls.min.js') });
  const addr = await app.listen();
  return { tmpDir, app, store, baseUrl: `http://127.0.0.1:${addr.port}` };
}

test('serves nested ABR HLS manifests with no-store, hides secrets, and blocks traversal', async () => {
  const ctx = await setupServer();
  try {
    const statusRes = await fetch(`${ctx.baseUrl}/api/status`);
    assert.equal(statusRes.status, 200);
    const body = await statusRes.text();
    assert.ok(!body.includes('obs-secret'));
    assert.ok(!body.includes('adm-secret'));

    const masterRes = await fetch(`${ctx.baseUrl}/hls/master.m3u8`);
    assert.equal(masterRes.status, 200);
    assert.equal(masterRes.headers.get('cache-control'), 'no-store');

    const variantRes = await fetch(`${ctx.baseUrl}/hls/v0/index.m3u8`);
    assert.equal(variantRes.status, 200);
    assert.equal(variantRes.headers.get('cache-control'), 'no-store');

    const segRes = await fetch(`${ctx.baseUrl}/hls/v0/seg_000001.ts`);
    assert.equal(segRes.status, 200);

    const headVendor = await fetch(`${ctx.baseUrl}/vendor/hls.min.js`, { method: 'HEAD' });
    assert.equal(headVendor.status, 200);
    assert.equal(await headVendor.text(), '');

    const badPath = await fetch(`${ctx.baseUrl}/hls/v0/%2e%2e/%2e%2e/hls.min.js`);
    assert.ok(badPath.status === 400 || badPath.status === 404);
  } finally {
    await ctx.app.close();
    await fs.rm(ctx.tmpDir, { recursive: true, force: true });
  }
});

test('viewer passcode gate, SSE, chat bounds/rate-limit/moderation, and admin endpoints enforce auth', async () => {
  const ctx = await setupServer({ VIEWER_PASSCODE: 'vip99' });
  const abort = new AbortController();
  try {
    const lockedStatus = await fetch(`${ctx.baseUrl}/api/status`);
    assert.equal(lockedStatus.status, 401);
    const lockedBody = await lockedStatus.json();
    assert.equal(lockedBody.passcodeRequired, true);

    const badPass = await fetch(`${ctx.baseUrl}/api/auth`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ passcode: 'wrong' }),
    });
    assert.equal(badPass.status, 401);

    const okPass = await fetch(`${ctx.baseUrl}/api/auth`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ passcode: 'vip99' }),
    });
    assert.equal(okPass.status, 200);
    const cookie = okPass.headers.get('set-cookie').split(';')[0];

    const unlockedHls = await fetch(`${ctx.baseUrl}/hls/master.m3u8`, { headers: { cookie } });
    assert.equal(unlockedHls.status, 200);

    const sseRes = await fetch(`${ctx.baseUrl}/api/events`, { headers: { cookie }, signal: abort.signal });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body.getReader();
    const firstChunk = new TextDecoder().decode((await reader.read()).value);
    assert.ok(firstChunk.includes('event: init'));

    const hugeChat = await fetch(`${ctx.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ author: 'Kai', text: 'x'.repeat(20_000) }),
    });
    assert.equal(hugeChat.status, 413);

    const chatRes = await fetch(`${ctx.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ author: 'Kai', text: '4K looks great' }),
    });
    assert.equal(chatRes.status, 201);
    const created = await chatRes.json();

    const burstRes = await fetch(`${ctx.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ author: 'Kai', text: 'spam' }),
    });
    assert.equal(burstRes.status, 429);

    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/obs`)).status, 401);

    const obsRes = await fetch(`${ctx.baseUrl}/api/admin/obs`, {
      headers: { authorization: 'Bearer adm-secret' },
    });
    assert.equal(obsRes.status, 200);
    const obsJson = await obsRes.json();
    assert.equal(obsJson.streamKey, 'obs-secret');

    const metaRes = await fetch(`${ctx.baseUrl}/api/admin/meta`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json', authorization: 'Bearer adm-secret' },
      body: JSON.stringify({ title: '4K Test Broadcast' }),
    });
    assert.equal(metaRes.status, 200);
    assert.equal(ctx.store.getSnapshot().title, '4K Test Broadcast');

    const delRes = await fetch(`${ctx.baseUrl}/api/admin/chat/${created.id}`, {
      method: 'DELETE',
      headers: { authorization: 'Bearer adm-secret' },
    });
    assert.equal(delRes.status, 200);
    assert.equal(ctx.store.getChatHistory().length, 0);
  } finally {
    abort.abort();
    await ctx.app.close();
    await fs.rm(ctx.tmpDir, { recursive: true, force: true });
  }
});

test('serves built React Native Web assets with proper cache headers and blocks static traversal', async () => {
  const ctx = await setupServer();
  try {
    await fs.mkdir(path.join(ctx.tmpDir, 'public', 'assets'), { recursive: true });
    await fs.writeFile(path.join(ctx.tmpDir, 'public', 'assets', 'index-abc123.js'), 'console.log("rnw");');

    const rootRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(rootRes.status, 200);
    assert.equal(rootRes.headers.get('cache-control'), 'no-cache');
    assert.ok((await rootRes.text()).includes('<h1>Live</h1>'));

    for (const spaRoute of ['/obs', '/obs/', '/setup']) {
      const spaRes = await fetch(`${ctx.baseUrl}${spaRoute}`);
      assert.equal(spaRes.status, 200);
      assert.equal(spaRes.headers.get('cache-control'), 'no-cache');
      assert.ok((await spaRes.text()).includes('<h1>Live</h1>'));
    }

    const missingRoute = await fetch(`${ctx.baseUrl}/nonexistent-page`);
    assert.equal(missingRoute.status, 404);

    const assetRes = await fetch(`${ctx.baseUrl}/assets/index-abc123.js`);
    assert.equal(assetRes.status, 200);
    assert.equal(assetRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    assert.match(assetRes.headers.get('content-type') || '', /application\/javascript/);

    const headAsset = await fetch(`${ctx.baseUrl}/assets/index-abc123.js`, { method: 'HEAD' });
    assert.equal(headAsset.status, 200);
    assert.equal(await headAsset.text(), '');

    const badStatic = await fetch(`${ctx.baseUrl}/assets/%2e%2e/%2e%2e/hls.min.js`);
    assert.ok(badStatic.status === 403 || badStatic.status === 404);
  } finally {
    await ctx.app.close();
    await fs.rm(ctx.tmpDir, { recursive: true, force: true });
  }
});
