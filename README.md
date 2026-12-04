# LiveWeb — Self-Hosted OBS Studio Live Stream Website

Watch your OBS Studio broadcast directly in any browser at **720p, 1080p, 1440p, or 4K (2160p)** with adaptive quality switching (`Auto` + manual resolution picker), live viewer count, optional passcode protection, and real-time moderated chat.

## Requirements

- **Node.js** `>= 20`
- **FFmpeg** installed on `PATH` (Apple Silicon Macs automatically use `h264_videotoolbox` hardware encoding for lower ABR tiers while passing through the top H.264 tier)
- **OBS Studio**

## Quick Start

```bash
npm install
npm start
```

`npm start` builds the React Native Web frontend (`client/`) into `dist/` and starts the Node.js + FFmpeg server. For frontend HMR development, run `npm start` in one terminal and `npm run dev` in another (Vite proxies `/api` and `/hls`).

On startup, the terminal prints:
- Viewer URL (`http://localhost:3000` and your LAN IP)
- OBS Configuration Page URL (`http://localhost:3000/obs` and your LAN IP)
- OBS Custom RTMP Server (`rtmp://localhost:1935/live`)
- OBS Stream Key (default `obs-stream`, customize with `STREAM_KEY=...`)
- Admin Token (used on the `/obs` configuration page for OBS credentials, live title edits, & chat moderation)

## OBS Studio Setup (720p–4K)

1. Open **OBS Studio → Settings → Stream**:
   - **Service:** `Custom...`
   - **Server:** `rtmp://localhost:1935/live` (or your Mac's LAN IP if OBS runs on another PC)
   - **Stream Key:** `obs-stream` (or your `STREAM_KEY`)
2. Open **Settings → Output**:
   - **Video Encoder:** Hardware H.264 (`Apple VT H264` / `NVENC H.264` / `x264`)
   - **Keyframe Interval:** `2 s` (important for clean adaptive switching)
3. Open **Settings → Video**:
   - Set **Output (Scaled) Resolution** to `1280x720`, `1920x1080`, `2560x1440`, or `3840x2160` (`4K`).
   - Click **Start Streaming** — the server automatically builds all ABR tiers at or below your OBS resolution without ever upscaling.

## Free Public HTTPS Sharing ($0 via Cloudflare Quick Tunnel)

To share your stream with viewers outside your Wi-Fi without port-forwarding or paid hosting:

```bash
brew install cloudflared
npm run tunnel
```

`cloudflared` prints a public `https://*.trycloudflare.com` URL you can share directly. Combine this with `VIEWER_PASSCODE=your-secret npm start` if you want viewers to enter a shared passcode first.

## Configuration Reference

Copy `.env.example` or pass environment variables directly:

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Web player HTTP port |
| `RTMP_PORT` | `1935` | OBS RTMP ingest port |
| `STREAM_KEY` | `obs-stream` | OBS stream key |
| `ADMIN_TOKEN` | random hex | Token for Broadcaster Setup & chat moderation |
| `VIEWER_PASSCODE` | unset | Optional shared viewer passcode (`HttpOnly` cookie) |
| `ABR_MODE` | `auto` | `auto` (720p–4K ABR ladder) or `passthrough` (single tier copy) |
| `VIDEO_ENCODER` | `h264_videotoolbox` | FFmpeg encoder for downscaled ABR tiers (`libx264` on non-macOS) |
| `STREAM_TITLE` | `Live OBS Broadcast` | Initial stream title |
| `STREAM_SUBTITLE` | `Streaming directly from OBS Studio` | Initial stream subtitle |

## Tests

```bash
npm test
```
