# OBS Live Stream Website Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a free, reliable, self-hosted live-streaming website in `devevivas/LiveWeb` that ingests OBS Studio over RTMP, serves adaptive 720p/1080p/1440p/4K HLS video with live chat and optional viewer passcode protection, and supports optional free HTTPS sharing via Cloudflare Tunnel.

**Architecture:** A zero-backend-dependency Node.js v24 server supervises a two-stage FFmpeg pipeline (`ffmpeg -listen 1` RTMP remux -> resolution-aware `h264_videotoolbox` ABR HLS ladder generating `master.m3u8` + `v0`..`vN` variant playlists), serves a dark-mode `hls.js` theater player with quality picker and Server-Sent Events live updates, and protects admin/passcode flows using `node:crypto` constant-time checks and HMAC-signed cookies.

**Tech Stack:** Node.js v24 (`node:http`, `node:crypto`, `node:child_process`, `node:fs`, `node:test`), FFmpeg 9.1 (`h264_videotoolbox`), `hls.js` (npm frontend package), vanilla HTML/CSS/ES modules, optional `cloudflared` CLI wrapper.

**Spec:** [2026-12-04-obs-live-stream-website-design.md](file:///Users/emmanuelvivas/Documents/LiveWebsite/docs/superpowers/specs/2026-12-04-obs-live-stream-website-design.md)

## Global Constraints

- Runtime: Node.js `>=20` and FFmpeg installed on PATH (`FFMPEG_PATH` override supported) with `h264_videotoolbox` on macOS Apple Silicon.
- Zero external backend npm dependencies; only `hls.js` is installed via npm and served locally at `/vendor/hls.min.js`.
- `streamKey`, `adminToken`, and `viewerPasscode` must never appear in unauthenticated endpoints (`/api/status`, `/api/events`).
- All user-supplied chat content, nicknames, and stream metadata must be rendered using `textContent` (never `innerHTML`).
- Never upscale an OBS stream above its incoming height (e.g., 1080p input generates `1080p` + `720p`, never `1440p`/`4K`).
- All automated tests must use `node --test` and pass offline without a live OBS Studio or `cloudflared` process.

## Review Focus

1. **Path traversal or arbitrary file access on `/hls/*`:** Requesting `/hls/../package.json`, `/hls/v0/../../.env`, or non-HLS files must return `400` or `404` and stay strictly inside `streamDir`. (Tested in Task 5)
2. **OBS resolution changes, no-audio feeds, and reconnects:** OBS stopping and restarting at a different resolution (e.g., 1080p -> 4K) or with muted/no audio must clean all `v*` directories and `master.m3u8`, reset state to `offline`, and cleanly spawn a fresh Stage-1 listener without crashing Stage 2. (Tested in Task 4)
3. **Stale HLS manifests & caching headers:** `master.m3u8` and `v*/index.m3u8` must be served with `Cache-Control: no-store`, and stale manifests older than `staleThresholdMs` must flip status back to `offline`. (Tested in Task 4 & Task 5)
4. **Chat XSS, oversized JSON, spam flooding, and moderation:** Empty/oversized/rapid messages must return `400`/`413`/`429`, HTML strings must stay literal text, and deleting/clearing chat via admin endpoints must sync over SSE. (Tested in Task 2, Task 5 & Task 6)
5. **Passcode gate & constant-time admin auth:** When `VIEWER_PASSCODE` is set, unauthenticated requests to `/api/status`, `/api/events`, `/api/chat`, and `/hls/*` must return `401`; tampered cookies and wrong Bearer tokens must be rejected with `crypto.timingSafeEqual`. (Tested in Task 3 & Task 5)

---

## File Structure

- `package.json`, `.gitignore`, `.env.example`, `README.md`: Project metadata, scripts (`start`, `test`, `tunnel`), `hls.js` dependency, and OBS/Cloudflare setup documentation.
- `src/config.js`: Parses and validates `AppConfig` (`httpPort`, `rtmpPort`, `abrMode`, `viewerPasscode`, `hlsSegmentSeconds`, etc.).
- `src/store.js`: `createStreamStore` managing stream state, detected resolution/variants, metadata, viewer count, rate-limited chat, and message deletion/clearing.
- `src/auth.js`: `verifyBearerToken`, `signViewerCookie`, `verifyViewerCookie`, and `resolveClientIp` using `node:crypto`.
- `src/ingest.js`: Two-stage FFmpeg RTMP-to-ABR-HLS supervisor (`selectAbrTiers`, `parseProbeInfo`, `parseFfmpegStatsLine`, `buildStage1Args`, `buildStage2Args`, `cleanStreamDir`, `createIngestSupervisor`).
- `src/server.js`: `createAppServer` serving static UI, local `hls.js`, nested `/hls/*` ABR playlists/segments, SSE `/api/events`, `/api/status`, `/api/auth`, `/api/chat`, and `/api/admin/*`.
- `src/index.js`: Main CLI entrypoint printing viewer/OBS/admin details and handling `SIGINT`/`SIGTERM`.
- `scripts/tunnel.js`: Optional free Cloudflare Quick Tunnel / Named Tunnel wrapper (`npm run tunnel`).
- `public/index.html`, `public/styles.css`, `public/app.js`: Theater UI, ABR quality selector (`Auto`, `4K`, `1440p`, `1080p`, `720p`), stats overlay, passcode lock modal, moderated live chat, and Broadcaster Setup modal.
- `test/*.test.js`: Automated unit and integration tests for `config`, `store`, `auth`, `ingest`, and `server`.

---

### Task 1: Project Scaffold, Config Loader & Git Remote

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `src/config.js`
- Test: `test/config.test.js`

**Interfaces:**
- Produces (`src/config.js`):
  - `loadConfig(env?: Record<string, string | undefined>, cwd?: string): AppConfig`
  - `AppConfig`: `{ httpPort: number, rtmpPort: number, httpHost: string, rtmpHost: string, streamKey: string, adminToken: string, viewerPasscode: string | null, cookieSecret: string, abrMode: 'auto' | 'passthrough', videoEncoder: string, streamDir: string, streamTitle: string, streamSubtitle: string, ffmpegPath: string, hlsSegmentSeconds: number, hlsListSize: number, chatMaxHistory: number, chatRateLimitMs: number }`

- [ ] **Step 1: Initialize `package.json`, `.gitignore`, `.env.example`, and install `hls.js`**

Create `package.json` with `"type": "module"`, `"scripts": { "start": "node src/index.js", "test": "node --test test/*.test.js", "tunnel": "node scripts/tunnel.js" }`, and `"dependencies": { "hls.js": "^1.5.17" }`. Create `.gitignore` ignoring `node_modules/`, `.streams/`, and `.env`. Create `.env.example` listing all optional environment variables with comments. Run `npm install`.

- [ ] **Step 2: Write the failing test in `test/config.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadConfig } from '../src/config.js';

test('loadConfig applies ABR defaults and generates random secrets', () => {
  const cfg = loadConfig({}, '/tmp/live-site');
  assert.equal(cfg.httpPort, 3000);
  assert.equal(cfg.rtmpPort, 1935);
  assert.equal(cfg.streamKey, 'obs-stream');
  assert.equal(cfg.abrMode, 'auto');
  assert.equal(cfg.videoEncoder, 'h264_videotoolbox');
  assert.equal(cfg.viewerPasscode, null);
  assert.equal(cfg.hlsSegmentSeconds, 2);
  assert.equal(cfg.hlsListSize, 6);
  assert.equal(cfg.streamDir, path.resolve('/tmp/live-site', '.streams'));
  assert.ok(cfg.adminToken.length >= 16);
  assert.ok(cfg.cookieSecret.length >= 32);
});

test('loadConfig validates ports, streamKey, and abrMode', () => {
  const cfg = loadConfig({
    PORT: '8080',
    RTMP_PORT: '1936',
    STREAM_KEY: 'studio_4k',
    ADMIN_TOKEN: 'admin-secret',
    VIEWER_PASSCODE: 'friends2026',
    ABR_MODE: 'passthrough',
    VIDEO_ENCODER: 'libx264',
  }, '/tmp/live-site');

  assert.equal(cfg.httpPort, 8080);
  assert.equal(cfg.rtmpPort, 1936);
  assert.equal(cfg.streamKey, 'studio_4k');
  assert.equal(cfg.viewerPasscode, 'friends2026');
  assert.equal(cfg.abrMode, 'passthrough');
  assert.equal(cfg.videoEncoder, 'libx264');

  assert.throws(() => loadConfig({ PORT: '70000' }), /Invalid port/);
  assert.throws(() => loadConfig({ STREAM_KEY: 'bad key!' }), /Invalid STREAM_KEY/);
  assert.throws(() => loadConfig({ ABR_MODE: 'invalid' }), /Invalid ABR_MODE/);
});
```

- [ ] **Step 3: Run test to verify it fails**

Run: `node --test test/config.test.js`
Expected: FAIL with module not found (`../src/config.js`).

- [ ] **Step 4: Implement `loadConfig(env, cwd)` in `src/config.js`**

Parse integer ports (`1..65535`), validate `streamKey` (`/^[A-Za-z0-9_-]{3,64}$/`), validate `abrMode` (`'auto' | 'passthrough'`), default `videoEncoder` to `'h264_videotoolbox'` (or `'libx264'` on non-macOS), normalize `viewerPasscode` (`trim() || null`), and generate cryptographic random defaults for `adminToken` and `cookieSecret`.

- [ ] **Step 5: Run test to verify it passes**

Run: `node --test test/config.test.js`
Expected: PASS (2/2 tests).

- [ ] **Step 6: Commit & configure `devevivas/LiveWeb` remote**

```bash
git init -b main
git remote add origin https://github.com/devevivas/LiveWeb.git
git add package.json package-lock.json .gitignore .env.example docs/ src/config.js test/config.test.js
git commit -m "chore: scaffold project, config loader, and docs"
```

---

### Task 2: Stream State, ABR Metadata & Moderated Chat Store

**Files:**
- Create: `src/store.js`
- Test: `test/store.test.js`

**Interfaces:**
- Produces (`src/store.js`):
  - `class ValidationError extends Error`
  - `class RateLimitError extends Error`
  - `createStreamStore(options: { title: string, subtitle: string, chatMaxHistory: number, chatRateLimitMs: number, now?: () => number }): StreamStore`
  - `StreamStore` methods:
    - `getSnapshot(): { status: 'offline' | 'starting' | 'live', title: string, subtitle: string, startedAt: number | null, viewerCount: number, bitrateKbps: number | null, fps: number | null, sourceWidth: number | null, sourceHeight: number | null, variants: Array<{ id: string, label: string, height: number }> }`
    - `setStreamStatus(status: 'offline' | 'starting' | 'live', details?: { bitrateKbps?: number | null, fps?: number | null, sourceWidth?: number | null, sourceHeight?: number | null, variants?: Array<{ id: string, label: string, height: number }> }): boolean`
    - `updateMeta(patch: { title?: string, subtitle?: string }): { title: string, subtitle: string }`
    - `setViewerCount(count: number): void`
    - `getChatHistory(): ChatMessage[]`
    - `addChatMessage(input: { author: string, text: string, clientKey: string }): ChatMessage`
    - `addSystemMessage(text: string): ChatMessage`
    - `deleteChatMessage(id: string): boolean`
    - `clearChat(): void`
  - `ChatMessage`: `{ id: string, kind: 'user' | 'system', author: string, text: string, timestamp: number }`

- [ ] **Step 1: Write the failing tests in `test/store.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStreamStore, ValidationError, RateLimitError } from '../src/store.js';

test('stream status transitions track resolution variants and reset cleanly offline', () => {
  let clock = 1000;
  const store = createStreamStore({
    title: 'OBS Live',
    subtitle: '4K Stream',
    chatMaxHistory: 5,
    chatRateLimitMs: 1000,
    now: () => clock,
  });

  assert.equal(store.setStreamStatus('live', {
    bitrateKbps: 18000,
    fps: 60,
    sourceWidth: 3840,
    sourceHeight: 2160,
    variants: [{ id: 'v0', label: '4K', height: 2160 }, { id: 'v1', label: '1080p', height: 1080 }],
  }), true);

  const snap = store.getSnapshot();
  assert.equal(snap.startedAt, 1000);
  assert.equal(snap.sourceHeight, 2160);
  assert.equal(snap.variants.length, 2);

  assert.equal(store.setStreamStatus('offline'), true);
  const offSnap = store.getSnapshot();
  assert.equal(offSnap.startedAt, null);
  assert.equal(offSnap.sourceHeight, null);
  assert.deepEqual(offSnap.variants, []);
});

test('chat supports rate limiting, deletion, and clearing', () => {
  let clock = 10_000;
  const store = createStreamStore({
    title: 'Stream',
    subtitle: '',
    chatMaxHistory: 3,
    chatRateLimitMs: 1500,
    now: () => clock,
  });

  assert.throws(() => store.addChatMessage({ author: ' ', text: 'hi', clientKey: '1.1.1.1' }), ValidationError);
  const m1 = store.addChatMessage({ author: 'Alice', text: '<b>Hi</b>', clientKey: '1.1.1.1' });
  assert.throws(() => store.addChatMessage({ author: 'Alice', text: 'fast', clientKey: '1.1.1.1' }), RateLimitError);

  clock += 1600;
  const m2 = store.addChatMessage({ author: 'Bob', text: 'Hello', clientKey: '2.2.2.2' });
  assert.equal(store.deleteChatMessage(m1.id), true);
  assert.equal(store.deleteChatMessage('missing-id'), false);
  assert.deepEqual(store.getChatHistory().map((m) => m.id), [m2.id]);

  store.clearChat();
  assert.equal(store.getChatHistory().length, 0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/store.test.js`
Expected: FAIL with module not found (`../src/store.js`).

- [ ] **Step 3: Implement `src/store.js`**

Implement `ValidationError`, `RateLimitError`, and `createStreamStore`. Strip control characters (`[\x00-\x1f\x7f]`), enforce `author` (`1..24`), `text` (`1..300`), `title` (`1..100`), `subtitle` (`0..200`), maintain rolling `chatMaxHistory`, and reset metrics/variants when going `offline`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/store.test.js`
Expected: PASS (2/2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/store.js test/store.test.js
git commit -m "feat: add stream state, ABR variant metadata, and moderated chat store"
```

---

### Task 3: Security & Passcode Auth Helpers

**Files:**
- Create: `src/auth.js`
- Test: `test/auth.test.js`

**Interfaces:**
- Produces (`src/auth.js`):
  - `verifyBearerToken(authHeader: string | undefined, expectedToken: string): boolean`
  - `signViewerCookie(passcode: string, secret: string, maxAgeSeconds?: number): string`
  - `verifyViewerCookie(cookieHeader: string | undefined, expectedPasscode: string | null, secret: string): boolean`
  - `parseCookies(cookieHeader: string | undefined): Record<string, string>`

- [ ] **Step 1: Write the failing test in `test/auth.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyBearerToken, signViewerCookie, verifyViewerCookie } from '../src/auth.js';

test('verifyBearerToken performs constant-time match', () => {
  assert.equal(verifyBearerToken('Bearer my-token', 'my-token'), true);
  assert.equal(verifyBearerToken('Bearer wrong', 'my-token'), false);
  assert.equal(verifyBearerToken(undefined, 'my-token'), false);
});

test('viewer passcode cookies validate HMAC signatures and handle disabled passcode', () => {
  assert.equal(verifyViewerCookie(undefined, null, 'sec'), true);
  assert.equal(verifyViewerCookie(undefined, 'room123', 'sec'), false);

  const setCookie = signViewerCookie('room123', 'sec');
  const cookiePair = setCookie.split(';')[0];
  assert.equal(verifyViewerCookie(cookiePair, 'room123', 'sec'), true);
  assert.equal(verifyViewerCookie(`${cookiePair}x`, 'room123', 'sec'), false);
  assert.equal(verifyViewerCookie(cookiePair, 'changed-passcode', 'sec'), false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/auth.test.js`
Expected: FAIL with module not found (`../src/auth.js`).

- [ ] **Step 3: Implement `src/auth.js`**

Use `crypto.timingSafeEqual` for both Bearer token comparison (padding/checking length safely first) and HMAC-SHA256 verification of the viewer cookie (`liveweb_viewer`). Format cookie payload as `<sha256-of-passcode-hmac>`, returning `HttpOnly; Path=/; SameSite=Lax; Max-Age=...` from `signViewerCookie` so changing `VIEWER_PASSCODE` immediately invalidates old cookies.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/auth.test.js`
Expected: PASS (2/2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/auth.js test/auth.test.js
git commit -m "feat: add constant-time admin auth and viewer passcode cookies"
```

---

### Task 4: Two-Stage OBS RTMP-to-ABR-HLS Ingest Supervisor (720p–4K)

**Files:**
- Create: `src/ingest.js`
- Test: `test/ingest.test.js`

**Interfaces:**
- Consumes: `AppConfig` (`src/config.js`)
- Produces (`src/ingest.js`):
  - `ABR_LADDER`: `[{ height: 2160, label: '4K', bitrate: '18000k', maxrate: '21000k', bufsize: '36000k', audioBitrate: '192k' }, { height: 1440, label: '1440p', bitrate: '9000k', maxrate: '10500k', bufsize: '18000k', audioBitrate: '160k' }, { height: 1080, label: '1080p', bitrate: '5000k', maxrate: '6000k', bufsize: '10000k', audioBitrate: '160k' }, { height: 720, label: '720p', bitrate: '2800k', maxrate: '3400k', bufsize: '5600k', audioBitrate: '128k' }]`
  - `selectAbrTiers(sourceHeight: number, abrMode: 'auto' | 'passthrough'): Array<AbrTier>`
  - `parseProbeLine(line: string, current?: Partial<ProbeInfo>): ProbeInfo` (`{ width: number | null, height: number | null, videoCodec: string | null, hasAudio: boolean }`)
  - `parseFfmpegStatsLine(line: string): { bitrateKbps: number | null, fps: number | null } | null`
  - `buildStage1Args(config: AppConfig): string[]`
  - `buildStage2Args(config: AppConfig, probe: ProbeInfo, tiers: Array<AbrTier>): string[]`
  - `cleanStreamDir(streamDir: string): Promise<void>`
  - `createIngestSupervisor(options: { config: AppConfig, spawnFn?: typeof spawn, pollIntervalMs?: number, staleThresholdMs?: number, restartDelayMs?: number, onStatusChange: (status: 'offline' | 'starting' | 'live', details?: object) => void, onError?: (err: Error) => void }): { start(): Promise<void>, stop(): Promise<void> }`

- [ ] **Step 1: Write the failing tests in `test/ingest.test.js`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  selectAbrTiers,
  parseProbeLine,
  parseFfmpegStatsLine,
  buildStage1Args,
  buildStage2Args,
  cleanStreamDir,
  createIngestSupervisor,
} from '../src/ingest.js';
import { loadConfig } from '../src/config.js';

test('selectAbrTiers caps tiers at sourceHeight without upscaling and honors passthrough mode', () => {
  assert.deepEqual(selectAbrTiers(2160, 'auto').map((t) => t.height), [2160, 1440, 1080, 720]);
  assert.deepEqual(selectAbrTiers(1440, 'auto').map((t) => t.height), [1440, 1080, 720]);
  assert.deepEqual(selectAbrTiers(1080, 'auto').map((t) => t.height), [1080, 720]);
  assert.deepEqual(selectAbrTiers(720, 'auto').map((t) => t.height), [720]);
  assert.deepEqual(selectAbrTiers(2160, 'passthrough').map((t) => t.height), [2160]);
});

test('parseProbeLine detects codec, resolution, and audio stream presence', () => {
  let info = parseProbeLine('  Stream #0:0: Video: h264 (High), yuv420p(tv), 3840x2160 [SAR 1:1 DAR 16:9], 60 fps');
  assert.equal(info.width, 3840);
  assert.equal(info.height, 2160);
  assert.equal(info.videoCodec, 'h264');
  assert.equal(info.hasAudio, false);

  info = parseProbeLine('  Stream #0:1: Audio: aac (LC), 48000 Hz, stereo, fltp', info);
  assert.equal(info.hasAudio, true);
});

test('buildStage1Args listens on RTMP and buildStage2Args configures master.m3u8 and VideoToolbox ladder', () => {
  const cfg = loadConfig({ STREAM_KEY: 'obs4k', VIDEO_ENCODER: 'h264_videotoolbox' }, '/tmp/app');
  const s1 = buildStage1Args(cfg);
  assert.ok(s1.includes('-listen'));
  assert.ok(s1.includes('rtmp://0.0.0.0:1935/live/obs4k'));
  assert.equal(s1.at(-1), 'pipe:1');

  const tiers = selectAbrTiers(2160, 'auto');
  const s2 = buildStage2Args(cfg, { width: 3840, height: 2160, videoCodec: 'h264', hasAudio: false }, tiers);
  assert.ok(s2.includes('master.m3u8'));
  assert.ok(s2.includes('copy'));
  assert.ok(s2.includes('h264_videotoolbox'));
  assert.ok(!s2.includes('a:0'));
});

test('cleanStreamDir removes nested variant folders and supervisor restarts cleanly after OBS disconnect', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'obs-abr-'));
  await fs.mkdir(path.join(tmpDir, 'v0'), { recursive: true });
  await fs.writeFile(path.join(tmpDir, 'master.m3u8'), '#EXTM3U');
  await fs.writeFile(path.join(tmpDir, 'v0', 'seg_000001.ts'), 'ts');
  await fs.writeFile(path.join(tmpDir, 'keep.txt'), 'keep');

  await cleanStreamDir(tmpDir);
  assert.deepEqual(await fs.readdir(tmpDir), ['keep.txt']);

  const spawned = [];
  const fakeSpawn = (cmd, args) => {
    const proc = new EventEmitter();
    proc.stdout = new PassThrough();
    proc.stderr = new EventEmitter();
    proc.stdin = new PassThrough();
    proc.kill = () => proc.emit('close', 0, 'SIGTERM');
    spawned.push({ args, proc });
    return proc;
  };

  const events = [];
  const cfg = loadConfig({ STREAM_DIR: tmpDir, STREAM_KEY: 'abc' }, tmpDir);
  const supervisor = createIngestSupervisor({
    config: cfg,
    spawnFn: fakeSpawn,
    pollIntervalMs: 20,
    staleThresholdMs: 120,
    restartDelayMs: 20,
    onStatusChange: (status, details) => events.push({ status, details }),
  });

  await supervisor.start();
  assert.equal(spawned.length, 1);

  spawned[0].proc.stderr.emit('data', Buffer.from('Stream #0:0: Video: h264, yuv420p, 1920x1080, 60 fps\n'));
  spawned[0].proc.stdout.write(Buffer.from('FLV'));
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(spawned.length, 2);

  await fs.mkdir(path.join(tmpDir, 'v0'), { recursive: true });
  await fs.writeFile(path.join(tmpDir, 'master.m3u8'), '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=5000000\nv0/index.m3u8\n');
  await fs.writeFile(path.join(tmpDir, 'v0', 'index.m3u8'), '#EXTM3U\n#EXTINF:2.0,\nseg_000001.ts\n');
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(events.some((e) => e.status === 'live' && e.details.sourceHeight === 1080));

  spawned[0].proc.emit('close', 0, null);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(events.at(-1).status, 'offline');
  assert.equal(spawned.length, 3);

  await supervisor.stop();
  await fs.rm(tmpDir, { recursive: true, force: true });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/ingest.test.js`
Expected: FAIL with module not found (`../src/ingest.js`).

- [ ] **Step 3: Implement `src/ingest.js`**

Implement the two-stage pipeline:
- Stage 1 listens with `ffmpeg -hide_banner -loglevel info -listen 1 -rtmp_app live -rtmp_playpath <key> -i rtmp://... -c copy -f flv pipe:1`.
- Buffer Stage 1 stdout (capped at 8MB) until Stage 1 stderr yields video dimensions (or 400ms after video stream detection so audio stream line is also captured), then spawn Stage 2 (`-f flv -i pipe:0`) and flush buffered bytes + pipe Stage 1 stdout into Stage 2 stdin.
- Stage 2 keeps top tier as `-c:v:0 copy` when input is already `h264` and `height` matches `tiers[0].height` (or always in `passthrough`), and encodes remaining tiers via `config.videoEncoder` (`h264_videotoolbox` or `libx264`) with `-vf scale=-2:<height>` and aligned GOPs (`-g 60`). Omit audio mappings cleanly when `probe.hasAudio === false`.
- Output `-f hls -hls_time <hlsSegmentSeconds> -hls_list_size <hlsListSize> -hls_flags delete_segments+independent_segments+temp_file -master_pl_name master.m3u8 -var_stream_map ... <streamDir>/v%v/index.m3u8`.
- Poll `master.m3u8` and `v0/index.m3u8` mtime; clean `master.m3u8` and `v*` directories and respawn Stage 1 automatically whenever OBS disconnects or playlists go stale.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/ingest.test.js`
Expected: PASS (4/4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/ingest.js test/ingest.test.js
git commit -m "feat: add two-stage RTMP-to-ABR-HLS ingest supervisor (720p-4K)"
```

---

### Task 5: HTTP, Nested ABR HLS, Passcode Gate, SSE & Admin Server

**Files:**
- Create: `src/server.js`
- Test: `test/server.test.js`

**Interfaces:**
- Consumes: `AppConfig` (`src/config.js`), `StreamStore` (`src/store.js`), `src/auth.js`
- Produces (`src/server.js`):
  - `createAppServer(options: { config: AppConfig, store: StreamStore, publicDir: string, hlsJsPath: string }): { server: http.Server, listen(): Promise<{ port: number, host: string }>, close(): Promise<void>, broadcast(event: string, data: unknown): void }`

- [ ] **Step 1: Write the failing tests in `test/server.test.js`**

```js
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
  const store = createStreamStore({ title: config.streamTitle, subtitle: config.streamSubtitle, chatMaxHistory: 50, chatRateLimitMs: 100 });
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

    const segRes = await fetch(`${ctx.baseUrl}/hls/v0/seg_000001.ts`);
    assert.equal(segRes.status, 200);

    const badPath = await fetch(`${ctx.baseUrl}/hls/v0/%2e%2e/%2e%2e/hls.min.js`);
    assert.ok(badPath.status === 400 || badPath.status === 404);
  } finally {
    await ctx.app.close();
    await fs.rm(ctx.tmpDir, { recursive: true, force: true });
  }
});

test('viewer passcode gate, SSE, chat moderation, and admin endpoints enforce auth', async () => {
  const ctx = await setupServer({ VIEWER_PASSCODE: 'vip99' });
  const abort = new AbortController();
  try {
    const lockedStatus = await fetch(`${ctx.baseUrl}/api/status`);
    assert.equal(lockedStatus.status, 401);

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

    const chatRes = await fetch(`${ctx.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({ author: 'Kai', text: '4K looks great' }),
    });
    assert.equal(chatRes.status, 201);
    const created = await chatRes.json();

    assert.equal((await fetch(`${ctx.baseUrl}/api/admin/obs`)).status, 401);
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test test/server.test.js`
Expected: FAIL with module not found (`../src/server.js`).

- [ ] **Step 3: Implement `src/server.js`**

Implement `createAppServer`:
- Validate `/hls/*` paths using regex `^/(master\.m3u8|v\d+/index\.m3u8|v\d+/seg_\d+\.ts)$` and `path.resolve` containment check inside `config.streamDir`.
- Enforce `verifyViewerCookie` on `/hls/*`, `/api/status`, `/api/events`, and `/api/chat` whenever `config.viewerPasscode` is configured (returning `401 { error: 'Passcode required', passcodeRequired: true }`). Keep `GET /`, `/styles.css`, `/app.js`, `/vendor/hls.min.js`, and `POST /api/auth` accessible so locked viewers can render the passcode prompt cleanly.
- Enforce `verifyBearerToken` on `GET /api/admin/obs`, `PATCH /api/admin/meta`, `DELETE /api/admin/chat`, and `DELETE /api/admin/chat/:id`.
- Track active SSE clients, keep `viewerCount` updated, send `init`, `status`, `chat`, `chat-delete`, and `chat-clear` events, and emit `: keepalive\n\n` every 25s.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test test/server.test.js`
Expected: PASS (2/2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/server.js test/server.test.js
git commit -m "feat: add HTTP, ABR HLS, passcode gate, SSE, and admin API server"
```

---

### Task 6: Theater Viewer UI (`public/`), CLI Entrypoint, Cloudflare Tunnel Helper & Docs

**Files:**
- Create: `public/index.html`
- Create: `public/styles.css`
- Create: `public/app.js`
- Create: `src/index.js`
- Create: `scripts/tunnel.js`
- Create: `README.md`

**Interfaces:**
- Consumes: `loadConfig`, `createStreamStore`, `createIngestSupervisor`, `createAppServer`, `/vendor/hls.min.js`, `/hls/master.m3u8`, `/api/status`, `/api/events`, `/api/auth`, `/api/chat`, `/api/admin/*`.

- [ ] **Step 1: Create `public/index.html` and `public/styles.css`**

Build the responsive dark-mode broadcast layout:
- Header bar: stream title, subtitle, `LIVE` / `CONNECTING` / `OFFLINE` status pill, viewer count, uptime counter, detected resolution pill (`4K` / `1440p` / `1080p` / `720p`), and `Broadcaster Setup` button.
- Primary 16:9 stage: `<video id="player" playsinline controls>` + standby overlay + custom floating bar (`Quality` selector `<select>` populated with `Auto` + available tiers like `4K (2160p)`, `1440p`, `1080p`, `720p`, `Jump to Live` button, `Stats` toggle overlay showing active level/bitrate/latency, `Theater Mode` toggle, `PiP`, `Fullscreen`).
- Right-hand live chat sidebar: persisted nickname input, scrollable feed with unread-scroll pause indicator, broadcaster delete/clear controls (shown when `adminToken` is unlocked in `sessionStorage`), and rate-limited message form.
- Modals: Passcode Gate modal (shown on `401 passcodeRequired`) and Broadcaster Setup modal (admin token unlock, one-click copy OBS RTMP Server & Stream Key, recommended OBS 4K60 / 2s keyframe settings, live title/subtitle editor, and clear-chat button).

- [ ] **Step 2: Create `public/app.js`**

Wire browser logic safely (strictly `textContent` for all untrusted text):
- Fetch `GET /api/status` (opening the Passcode modal if `401`) and connect `EventSource('/api/events')`.
- Initialize `Hls` (`/vendor/hls.min.js`) targeting `/hls/master.m3u8` with low-latency live config and `hls.on(Hls.Events.MANIFEST_PARSED, ...)` to populate the Quality dropdown (`Auto` = `-1`, plus each level formatted by height e.g. `2160p (4K)`), updating the active-quality badge on `LEVEL_SWITCHED`. Fall back cleanly to native `video.src = '/hls/master.m3u8'` on Safari.
- Auto-reload player when SSE transitions `status` to `'live'`, handle fatal HLS errors with backoff recovery, and sync `chat`, `chat-delete`, and `chat-clear` events.

- [ ] **Step 3: Create `src/index.js`, `scripts/tunnel.js`, and `README.md`**

- `src/index.js`: Start HTTP server + ingest supervisor, print formatted terminal startup summary (Local & LAN Viewer URLs, OBS Custom RTMP Server URL, Stream Key, Admin Token, Passcode status, and `npm run tunnel` tip), and handle `SIGINT`/`SIGTERM`.
- `scripts/tunnel.js`: Check if `cloudflared` is installed (printing `brew install cloudflared` if missing); otherwise spawn `cloudflared tunnel --url http://localhost:<PORT>` forwarding output cleanly so the user gets an instant free HTTPS `https://*.trycloudflare.com` URL.
- `README.md`: Quick-start guide, OBS Studio 720p–4K setup instructions (`Keyframe Interval: 2s`, H.264/VideoToolbox), free Cloudflare Tunnel setup, and environment variable reference.

- [ ] **Step 4: Run full test suite & verify startup smoke check**

Run: `node --test test/*.test.js`
Expected: All tests across `config.test.js`, `store.test.js`, `auth.test.js`, `ingest.test.js`, and `server.test.js` PASS.

Run smoke check:
```bash
node src/index.js
```
Confirm startup banner prints Local/LAN URLs, OBS RTMP Server, Stream Key, and Admin Token, verify `http://localhost:3000` loads cleanly with standby UI, and stop cleanly with `Ctrl+C`.

- [ ] **Step 5: Commit**

```bash
git add public/index.html public/styles.css public/app.js src/index.js scripts/tunnel.js README.md
git commit -m "feat: add 4K ABR viewer UI, live chat moderation, CLI, and tunnel helper"
```

---

## Self-Review

- **Spec coverage:** Every requirement in [2026-12-04-obs-live-stream-website-design.md](file:///Users/emmanuelvivas/Documents/LiveWebsite/docs/superpowers/specs/2026-12-04-obs-live-stream-website-design.md) (OBS RTMP ingest, 720p/1080p/1440p/4K non-upscaling ABR with M2 `h264_videotoolbox`, passthrough fallback, free `cloudflared` HTTPS sharing, optional viewer passcode, live chat + moderation, Broadcaster Setup modal, `devevivas/LiveWeb` remote) maps to Tasks 1–6.
- **Type & name consistency:** `loadConfig`, `createStreamStore`, `ValidationError`, `RateLimitError`, `verifyBearerToken`, `signViewerCookie`, `verifyViewerCookie`, `selectAbrTiers`, `parseProbeLine`, `buildStage1Args`, `buildStage2Args`, `cleanStreamDir`, `createIngestSupervisor`, and `createAppServer` match across all Interfaces and test files.
- **Review Focus coverage:** All 5 failure modes map directly to automated tests in Tasks 2, 3, 4, and 5.
