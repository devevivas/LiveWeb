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

  const stats = parseFfmpegStatsLine('frame=  120 fps=60.0 q=-1.0 size=N/A time=00:00:02.00 bitrate=3520.5kbits/s speed=1.00x');
  assert.deepEqual(stats, { fps: 60, bitrateKbps: 3521 });
  assert.equal(parseFfmpegStatsLine('random log line'), null);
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
    probeWindowMs: 10,
    onStatusChange: (status, details) => events.push({ status, details }),
  });

  try {
    await supervisor.start();
    assert.equal(spawned.length, 1);

    spawned[0].proc.stderr.emit('data', Buffer.from('Stream #0:0: Video: h264, yuv420p, 1920x1080, 60 fps\n'));
    spawned[0].proc.stdout.write(Buffer.from('FLV-HEADER-'));
    // Trigger immediate Stage 2 launch, then emit stdout during async mkdir before Stage 2 spawns
    spawned[0].proc.stderr.emit('data', Buffer.from('Output #0, flv, to pipe:1\n'));
    spawned[0].proc.stdout.write(Buffer.from('DURING-MKDIR'));
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(spawned.length, 2);

    const pipedToStage2 = spawned[1].proc.stdin.read()?.toString('utf8') ?? '';
    assert.equal(pipedToStage2, 'FLV-HEADER-DURING-MKDIR');

    await fs.mkdir(path.join(tmpDir, 'v0'), { recursive: true });
    await fs.writeFile(path.join(tmpDir, 'master.m3u8'), '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=5000000\nv0/index.m3u8\n');
    await fs.writeFile(path.join(tmpDir, 'v0', 'index.m3u8'), '#EXTM3U\n#EXTINF:2.0,\nseg_000001.ts\n');
    await new Promise((r) => setTimeout(r, 50));
    assert.ok(events.some((e) => e.status === 'live' && e.details.sourceHeight === 1080));

    spawned[0].proc.emit('close', 0, null);
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(events.at(-1).status, 'offline');
    assert.equal(spawned.length, 3);
  } finally {
    await supervisor.stop();
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
