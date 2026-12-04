import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.js';
import { createStreamStore } from './store.js';
import { createIngestSupervisor } from './ingest.js';
import { createAppServer } from './server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function getLanAddresses() {
  const out = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family === 'IPv4' && !info.internal) {
        out.push(info.address);
      }
    }
  }
  return [...new Set(out)];
}

async function main() {
  const config = loadConfig(process.env, rootDir);
  const store = createStreamStore({
    title: config.streamTitle,
    subtitle: config.streamSubtitle,
    chatMaxHistory: config.chatMaxHistory,
    chatRateLimitMs: config.chatRateLimitMs,
  });

  const app = createAppServer({
    config,
    store,
    publicDir: path.join(rootDir, 'dist'),
    hlsJsPath: path.join(rootDir, 'node_modules', 'hls.js', 'dist', 'hls.min.js'),
  });

  const addr = await app.listen();
  let lastStatus = 'offline';

  const supervisor = createIngestSupervisor({
    config,
    onStatusChange(status, details) {
      const changed = store.setStreamStatus(status, details);
      if (changed && status === 'live' && lastStatus !== 'live') {
        const tierList = (details?.variants ?? []).map((v) => v.label).join(', ');
        const msg = store.addSystemMessage(
          tierList ? `Stream went live (${tierList})` : 'Stream went live',
        );
        app.broadcast('chat', msg);
      } else if (changed && status === 'offline' && lastStatus === 'live') {
        const msg = store.addSystemMessage('Stream ended');
        app.broadcast('chat', msg);
      }
      lastStatus = status;
      app.broadcast('status', store.getSnapshot());
    },
    onError(err) {
      console.error('[ingest]', err.message);
    },
  });

  await supervisor.start();

  const lanIps = getLanAddresses();
  console.log('\n=== LiveWeb OBS Stream Server Ready ===');
  console.log(`Viewer (Local):     http://localhost:${addr.port}`);
  console.log(`OBS Config (Local): http://localhost:${addr.port}/obs`);
  for (const ip of lanIps) {
    console.log(`Viewer (LAN):       http://${ip}:${addr.port}`);
    console.log(`OBS Config (LAN):   http://${ip}:${addr.port}/obs`);
  }
  console.log(`OBS Custom Server:  rtmp://localhost:${config.rtmpPort}/live`);
  console.log(`OBS Stream Key:     ${config.streamKey}`);
  console.log(`ABR Mode:           ${config.abrMode} (encoder: ${config.videoEncoder}, up to 4K 2160p)`);
  console.log(`Viewer Passcode:    ${config.viewerPasscode ? 'enabled' : 'disabled (anyone with link)'}`);
  console.log(`Admin Token:        ${config.adminToken}`);
  console.log('Share publicly ($0): npm run tunnel\n');

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`\nShutting down (${signal})...`);
    await supervisor.stop();
    await app.close();
    process.exit(0);
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
