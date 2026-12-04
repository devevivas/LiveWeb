import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';

export const ABR_LADDER = [
  {
    height: 2160,
    label: '4K',
    bitrate: '18000k',
    maxrate: '21000k',
    bufsize: '36000k',
    audioBitrate: '192k',
  },
  {
    height: 1440,
    label: '1440p',
    bitrate: '9000k',
    maxrate: '10500k',
    bufsize: '18000k',
    audioBitrate: '160k',
  },
  {
    height: 1080,
    label: '1080p',
    bitrate: '5000k',
    maxrate: '6000k',
    bufsize: '10000k',
    audioBitrate: '160k',
  },
  {
    height: 720,
    label: '720p',
    bitrate: '2800k',
    maxrate: '3400k',
    bufsize: '5600k',
    audioBitrate: '128k',
  },
];

const MAX_PROBE_BUFFER_BYTES = 8 * 1024 * 1024;
const VIDEO_STREAM_RE = /Stream #\d+:\d+.*:\s*Video:\s*([a-zA-Z0-9_]+).*?,\s*(\d{2,5})x(\d{2,5})\b/;
const AUDIO_STREAM_RE = /Stream #\d+:\d+.*:\s*Audio:/;
const STATS_FPS_RE = /\bfps=\s*([0-9]+(?:\.[0-9]+)?)/;
const STATS_BITRATE_RE = /\bbitrate=\s*([0-9]+(?:\.[0-9]+)?)\s*kbits\/s/;

/**
 * Selects non-upscaling ABR tiers for the detected incoming video height.
 * @param {number} sourceHeight
 * @param {'auto' | 'passthrough'} abrMode
 */
export function selectAbrTiers(sourceHeight, abrMode = 'auto') {
  const height = Number.isFinite(sourceHeight) && sourceHeight > 0 ? Math.floor(sourceHeight) : 1080;
  if (abrMode === 'passthrough') {
    const matched = ABR_LADDER.find((t) => t.height === height);
    if (matched) return [{ ...matched }];
    return [{
      height,
      label: height >= 2160 ? '4K' : `${height}p`,
      bitrate: '8000k',
      maxrate: '10000k',
      bufsize: '16000k',
      audioBitrate: '160k',
    }];
  }

  const belowOrEqual = ABR_LADDER.filter((t) => t.height <= height).map((t) => ({ ...t }));
  if (belowOrEqual.length > 0) {
    if (belowOrEqual[0].height !== height) {
      belowOrEqual.unshift({
        height,
        label: height >= 2160 ? '4K' : `${height}p`,
        bitrate: '8000k',
        maxrate: '10000k',
        bufsize: '16000k',
        audioBitrate: '160k',
      });
    }
    return belowOrEqual;
  }

  return [{
    height,
    label: `${height}p`,
    bitrate: '2000k',
    maxrate: '2500k',
    bufsize: '4000k',
    audioBitrate: '128k',
  }];
}

/**
 * Updates probe metadata from an FFmpeg stderr diagnostic line.
 * @param {string} line
 * @param {{ width?: number | null, height?: number | null, videoCodec?: string | null, hasAudio?: boolean }} [current]
 */
export function parseProbeLine(line, current = {}) {
  const next = {
    width: current.width ?? null,
    height: current.height ?? null,
    videoCodec: current.videoCodec ?? null,
    hasAudio: Boolean(current.hasAudio),
  };

  const videoMatch = VIDEO_STREAM_RE.exec(line);
  if (videoMatch) {
    next.videoCodec = videoMatch[1].toLowerCase();
    next.width = Number(videoMatch[2]);
    next.height = Number(videoMatch[3]);
  }
  if (AUDIO_STREAM_RE.test(line)) {
    next.hasAudio = true;
  }
  return next;
}

/**
 * Extracts live FPS and bitrate in kbps from an FFmpeg stats line.
 * @param {string} line
 * @returns {{ bitrateKbps: number | null, fps: number | null } | null}
 */
export function parseFfmpegStatsLine(line) {
  const fpsMatch = STATS_FPS_RE.exec(line);
  const brMatch = STATS_BITRATE_RE.exec(line);
  if (!fpsMatch && !brMatch) return null;
  return {
    fps: fpsMatch ? Math.round(Number(fpsMatch[1])) : null,
    bitrateKbps: brMatch ? Math.round(Number(brMatch[1])) : null,
  };
}

/**
 * Builds FFmpeg Stage 1 arguments to accept OBS RTMP and remux FLV to stdout.
 * @param {import('./config.js').loadConfig extends (...args: any) => infer R ? R : never} config
 * @returns {string[]}
 */
export function buildStage1Args(config) {
  const rtmpUrl = `rtmp://${config.rtmpHost}:${config.rtmpPort}/live/${config.streamKey}`;
  return [
    '-hide_banner',
    '-loglevel', 'info',
    '-listen', '1',
    '-rtmp_app', 'live',
    '-rtmp_playpath', config.streamKey,
    '-i', rtmpUrl,
    '-c', 'copy',
    '-f', 'flv',
    'pipe:1',
  ];
}

/**
 * Builds FFmpeg Stage 2 arguments to produce an ABR HLS ladder (master.m3u8 + v0..vN).
 * @param {ReturnType<import('./config.js').loadConfig>} config
 * @param {{ width: number | null, height: number | null, videoCodec: string | null, hasAudio: boolean }} probe
 * @param {Array<{ height: number, label: string, bitrate: string, maxrate: string, bufsize: string, audioBitrate: string }>} tiers
 * @returns {string[]}
 */
export function buildStage2Args(config, probe, tiers) {
  const args = [
    '-hide_banner',
    '-loglevel', 'warning',
    '-stats',
    '-f', 'flv',
    '-i', 'pipe:0',
  ];

  const streamMap = [];
  const isVideoToolbox = config.videoEncoder.includes('videotoolbox');

  tiers.forEach((tier, idx) => {
    const canCopyTop =
      idx === 0 &&
      (config.abrMode === 'passthrough' ||
        (probe.videoCodec === 'h264' && probe.height === tier.height));

    args.push('-map', '0:v:0');
    if (canCopyTop) {
      args.push(`-c:v:${idx}`, 'copy');
    } else {
      args.push(
        `-c:v:${idx}`, config.videoEncoder,
        `-filter:v:${idx}`, `scale=-2:${tier.height}`,
        `-b:v:${idx}`, tier.bitrate,
        `-maxrate:v:${idx}`, tier.maxrate,
        `-bufsize:v:${idx}`, tier.bufsize,
        '-g', '60',
        '-keyint_min', '60',
      );
      if (isVideoToolbox) {
        args.push('-realtime', '1', '-allow_sw', '1');
      } else if (config.videoEncoder === 'libx264') {
        args.push('-preset', 'veryfast', '-tune', 'zerolatency');
      }
    }

    if (probe.hasAudio) {
      args.push(
        '-map', '0:a:0',
        `-c:a:${idx}`, 'aac',
        `-b:a:${idx}`, tier.audioBitrate,
        '-ar', '48000',
      );
      streamMap.push(`v:${idx},a:${idx}`);
    } else {
      streamMap.push(`v:${idx}`);
    }
  });

  args.push(
    '-f', 'hls',
    '-hls_time', String(config.hlsSegmentSeconds),
    '-hls_list_size', String(config.hlsListSize),
    '-hls_flags', 'delete_segments+independent_segments+temp_file',
    '-master_pl_name', 'master.m3u8',
    '-var_stream_map', streamMap.join(' '),
    '-hls_segment_filename', path.join(config.streamDir, 'v%v', 'seg_%06d.ts'),
    path.join(config.streamDir, 'v%v', 'index.m3u8'),
  );

  return args;
}

/**
 * Removes HLS manifests, segments, and vN variant directories without touching unrelated files.
 * @param {string} streamDir
 */
export async function cleanStreamDir(streamDir) {
  let entries = [];
  try {
    entries = await fs.readdir(streamDir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return;
    throw err;
  }

  await Promise.all(entries.map(async (entry) => {
    const full = path.join(streamDir, entry.name);
    if (entry.isDirectory() && /^v\d+$/.test(entry.name)) {
      await fs.rm(full, { recursive: true, force: true });
      return;
    }
    if (entry.isFile() && (/\.m3u8(\.tmp)?$/i.test(entry.name) || /\.ts(\.tmp)?$/i.test(entry.name))) {
      await fs.rm(full, { force: true });
    }
  }));
}

/**
 * Supervises two-stage RTMP-to-ABR-HLS FFmpeg processes and emits stream status updates.
 * @param {{
 *   config: ReturnType<import('./config.js').loadConfig>,
 *   spawnFn?: typeof spawn,
 *   pollIntervalMs?: number,
 *   staleThresholdMs?: number,
 *   restartDelayMs?: number,
 *   probeWindowMs?: number,
 *   onStatusChange: (status: 'offline' | 'starting' | 'live', details?: object) => void,
 *   onError?: (err: Error) => void,
 * }} options
 */
export function createIngestSupervisor(options) {
  const {
    config,
    spawnFn = spawn,
    pollIntervalMs = 500,
    staleThresholdMs = 8000,
    restartDelayMs = 500,
    probeWindowMs = 120,
    onStatusChange,
    onError = () => {},
  } = options;

  let stopped = false;
  let stage1 = null;
  let stage2 = null;
  let pollTimer = null;
  let restartTimer = null;
  let probeTimer = null;
  let currentStatus = 'offline';
  let activeTiers = [];
  let probeInfo = { width: null, height: null, videoCodec: null, hasAudio: false };
  let latestStats = { bitrateKbps: null, fps: null };

  function emitStatus(nextStatus, extra = {}) {
    currentStatus = nextStatus;
    if (nextStatus === 'offline') {
      onStatusChange('offline', {});
      return;
    }
    onStatusChange(nextStatus, {
      bitrateKbps: latestStats.bitrateKbps,
      fps: latestStats.fps,
      sourceWidth: probeInfo.width,
      sourceHeight: probeInfo.height,
      variants: activeTiers.map((t, idx) => ({ id: `v${idx}`, label: t.label, height: t.height })),
      ...extra,
    });
  }

  function killProcess(proc) {
    if (!proc) return;
    try {
      proc.kill('SIGTERM');
    } catch {
      // Ignore already exited processes
    }
  }

  async function resetSession() {
    clearTimeout(probeTimer);
    probeTimer = null;
    const p1 = stage1;
    const p2 = stage2;
    stage1 = null;
    stage2 = null;
    killProcess(p2);
    killProcess(p1);
    latestStats = { bitrateKbps: null, fps: null };
    probeInfo = { width: null, height: null, videoCodec: null, hasAudio: false };
    activeTiers = [];
    await cleanStreamDir(config.streamDir);
    if (currentStatus !== 'offline') {
      emitStatus('offline');
    }
  }

  function scheduleRespawn() {
    if (stopped || restartTimer) return;
    restartTimer = setTimeout(async () => {
      restartTimer = null;
      if (!stopped) {
        await cleanStreamDir(config.streamDir);
        spawnSession();
      }
    }, restartDelayMs);
  }

  function spawnSession() {
    if (stopped) return;

    probeInfo = { width: null, height: null, videoCodec: null, hasAudio: false };
    latestStats = { bitrateKbps: null, fps: null };
    activeTiers = [];
    let stage2Launched = false;
    let bufferedBytes = 0;
    const pendingChunks = [];
    let stderrBuf1 = '';
    let stderrBuf2 = '';

    const proc1 = spawnFn(config.ffmpegPath, buildStage1Args(config), {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    stage1 = proc1;

    async function launchStage2() {
      if (stage2Launched || stopped || stage1 !== proc1) return;
      stage2Launched = true;
      clearTimeout(probeTimer);
      probeTimer = null;

      const sourceHeight = probeInfo.height ?? 1080;
      activeTiers = selectAbrTiers(sourceHeight, config.abrMode);
      emitStatus('starting');

      try {
        await Promise.all(
          activeTiers.map((_, idx) => fs.mkdir(path.join(config.streamDir, `v${idx}`), { recursive: true })),
        );
      } catch (err) {
        onError(err);
        return;
      }

      if (stopped || stage1 !== proc1) return;

      const proc2 = spawnFn(config.ffmpegPath, buildStage2Args(config, probeInfo, activeTiers), {
        stdio: ['pipe', 'ignore', 'pipe'],
      });
      stage2 = proc2;

      proc2.stdin.on('error', () => {
        // Stage 2 stdin EPIPE during teardown is expected
      });

      while (pendingChunks.length > 0) {
        const chunk = pendingChunks.shift();
        if (proc2.stdin.writable) proc2.stdin.write(chunk);
      }
      bufferedBytes = 0;

      proc2.stderr?.on('data', (chunk) => {
        stderrBuf2 += chunk.toString('utf8');
        const lines = stderrBuf2.split(/\r?\n|\r/);
        stderrBuf2 = lines.pop() ?? '';
        for (const line of lines) {
          const stats = parseFfmpegStatsLine(line);
          if (stats) {
            latestStats = stats;
            if (currentStatus === 'live') {
              emitStatus('live');
            }
          }
        }
      });

      proc2.on('error', (err) => onError(err));
      proc2.on('close', () => {
        if (stage2 === proc2) {
          stage2 = null;
          if (stage1 === proc1) {
            killProcess(proc1);
          }
        }
      });
    }

    proc1.stdout?.on('data', (chunk) => {
      if (stage2?.stdin?.writable) {
        stage2.stdin.write(chunk);
        return;
      }
      if (!stage2Launched) {
        if (bufferedBytes + chunk.length <= MAX_PROBE_BUFFER_BYTES) {
          pendingChunks.push(chunk);
          bufferedBytes += chunk.length;
        }
      }
    });

    proc1.stderr?.on('data', (chunk) => {
      stderrBuf1 += chunk.toString('utf8');
      const lines = stderrBuf1.split(/\r?\n|\r/);
      stderrBuf1 = lines.pop() ?? '';
      for (const line of lines) {
        probeInfo = parseProbeLine(line, probeInfo);
        if (probeInfo.height && !stage2Launched) {
          if (/\bOutput #0\b|\bStream mapping:/i.test(line)) {
            void launchStage2();
          } else if (!probeTimer) {
            probeTimer = setTimeout(() => {
              void launchStage2();
            }, probeWindowMs);
          }
        }
      }
    });

    proc1.on('error', (err) => onError(err));
    proc1.on('close', async () => {
      if (stage1 !== proc1) return;
      stage1 = null;
      if (stage2?.stdin?.writable) {
        try {
          stage2.stdin.end();
        } catch {
          // Ignore close errors
        }
      }
      await resetSession();
      scheduleRespawn();
    });
  }

  async function pollManifest() {
    if (stopped || !stage2) return;
    const masterPath = path.join(config.streamDir, 'master.m3u8');
    const variantPath = path.join(config.streamDir, 'v0', 'index.m3u8');
    try {
      const [masterStat, variantStat] = await Promise.all([
        fs.stat(masterPath),
        fs.stat(variantPath),
      ]);
      const ageMs = Date.now() - Math.min(masterStat.mtimeMs, variantStat.mtimeMs);
      if (ageMs > staleThresholdMs) {
        await resetSession();
        scheduleRespawn();
        return;
      }
      const playlist = await fs.readFile(variantPath, 'utf8');
      if (playlist.includes('.ts') && currentStatus !== 'live') {
        emitStatus('live');
      }
    } catch {
      // Manifest not written yet while Stage 2 warms up
    }
  }

  return {
    async start() {
      stopped = false;
      await fs.mkdir(config.streamDir, { recursive: true });
      await cleanStreamDir(config.streamDir);
      spawnSession();
      pollTimer = setInterval(() => {
        void pollManifest();
      }, pollIntervalMs);
    },

    async stop() {
      stopped = true;
      clearInterval(pollTimer);
      clearTimeout(restartTimer);
      clearTimeout(probeTimer);
      pollTimer = null;
      restartTimer = null;
      probeTimer = null;
      await resetSession();
    },
  };
}
