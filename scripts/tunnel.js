import { spawn } from 'node:child_process';

const port = process.env.PORT || '3000';
const targetUrl = `http://localhost:${port}`;

const proc = spawn('cloudflared', ['tunnel', '--url', targetUrl], {
  stdio: 'inherit',
});

proc.on('error', (err) => {
  if (err.code === 'ENOENT') {
    console.error('\ncloudflared is not installed.');
    console.error('Install it free via Homebrew to share your stream over HTTPS:');
    console.error('  brew install cloudflared');
    console.error(`Then re-run: npm run tunnel (forwarding ${targetUrl})\n`);
    process.exit(1);
  }
  console.error('Failed to start cloudflared:', err.message);
  process.exit(1);
});

proc.on('exit', (code) => {
  process.exit(code ?? 0);
});
