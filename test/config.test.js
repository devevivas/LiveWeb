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
