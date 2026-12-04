# OBS Live Stream Website Design

## Intent & Why
Provide a free, reliable, self-hosted website pushed to `https://github.com/devevivas/LiveWeb.git` where viewers can watch a live OBS Studio broadcast directly in any modern browser at up to **4K (2160p)** with adaptive quality switching (`720p`, `1080p`, `1440p`, `4K`) and real-time chat.

## Goals, Non-Goals, and Anti-Goals
- **Goals:**
  - Direct OBS Studio ingest via standard Custom RTMP (`rtmp://<host>:1935/live` + stream key).
  - Adaptive Bitrate (ABR) HLS output supporting **720p, 1080p, 1440p, and 4K** via source passthrough on the top tier (`-c:v copy` when H.264) plus Apple M2 `h264_videotoolbox` hardware-encoded lower tiers (`Auto` + manual quality selector in the player). Never upscale above OBS's incoming resolution; include an `ABR_MODE=passthrough` fallback toggle.
  - Free, zero-cost remote viewer reach via optional **Cloudflare Tunnel (`cloudflared`)** over HTTPS alongside local/LAN playback, with zero router port-forwarding required.
  - Optional shared **Viewer Passcode** (`VIEWER_PASSCODE`) using `HttpOnly` HMAC-signed cookies so private streams can be gated without user accounts or databases.
  - Modern theater-mode viewer UI: `hls.js` player (plus Safari native HLS fallback), quality menu, live/offline auto-transition, viewer count, uptime timer, live stats toggle, rate-limited live chat, broadcaster message moderation, and a token-protected Broadcaster Setup modal.
- **Non-Goals:**
  - User registration/OAuth databases, VOD recording/DVR archives, paid cloud transcoding, or multi-host cluster orchestration.
- **Anti-Goals:**
  - Dropping OBS's RTMP connection while probing resolution, upscaling a 1080p feed into a fake 4K variant, leaking `streamKey`/`adminToken` to public endpoints, or requiring viewers to install external players.

## Constraints
- Runtime: Node.js `>=20` (verified `v24.22.3`) and FFmpeg `>=6` with `h264_videotoolbox` (verified `FFmpeg 9.1` on `Apple M2`).
- Zero paid services and zero external backend npm dependencies (`node:http`, `node:crypto`, `node:child_process`, `node:fs`, `node:test`). Only `hls.js` is installed via npm and served locally at `/vendor/hls.min.js`.
- All untrusted text (chat messages, author names, stream title/subtitle) must be rendered via `textContent`—never `innerHTML`.
- `streamKey`, `adminToken`, and `viewerPasscode` must never appear in unauthenticated endpoints (`/api/status`, `/api/events`).

## Approaches Considered (and Calls Made)
1. **Local Node Supervisor + Two-Stage FFmpeg RTMP-to-ABR-HLS + Optional Cloudflare Tunnel (Selected):**
   - *Ingest & ABR (User chose Option 1; two-stage probe-and-pipe + VideoToolbox ladder is our call):* Stage 1 (`ffmpeg -listen 1`) accepts OBS's RTMP connection and remuxes FLV (`-c copy`) to stdout without ever disconnecting OBS; once FFmpeg's stderr reports the incoming video dimensions, codec, and audio presence, the supervisor spawns Stage 2 (`ffmpeg -f flv -i pipe:0`) with an ABR ladder capped at or below OBS's input height (`2160p` passthrough + `1440p`/`1080p`/`720p` via `h264_videotoolbox`), writing `master.m3u8` and variant playlists (`v0`..`vN`) atomically.
   - *Remote Access & Privacy (Our call — free & reliable):* Local HTTP + LAN access out of the box, paired with an optional Cloudflare Quick/Named Tunnel helper (`npm run tunnel`) for free HTTPS internet sharing and an optional shared `VIEWER_PASSCODE` cookie gate.
   - *Trade-offs:* ~3–6s HLS latency instead of sub-second WebRTC, and single-host capacity bounded by home upload bandwidth and M2 thermal headroom. In exchange, it is 100% free, runs on already-installed tools, delivers smooth 720p–4K ABR across desktop and mobile browsers, and requires zero cloud setup.
2. **External Media Server (MediaMTX) / Paid Cloud Relay:**
   - *Trade-offs:* Requires installing external binaries or paying for cloud egress/transcoding.
3. **Single-Tier Passthrough Only (`-c:v copy`):**
   - *Trade-offs:* Minimal GPU load, but viewers on slower connections cannot step down from 4K/1440p and suffer buffering. (Preserved as `ABR_MODE=passthrough` config fallback.)

## Architecture Overview
- `src/config.js`: Environment configuration (ports, stream key, admin token, `abrMode`, `viewerPasscode`, HLS segment timing, chat limits).
- `src/store.js`: In-memory `createStreamStore` managing stream status, detected resolution/variants, metadata, viewer count, rate-limited chat history, and chat deletion/clear moderation.
- `src/auth.js`: Constant-time Bearer admin verification and HMAC-SHA256 `HttpOnly` viewer passcode cookie signing/verification.
- `src/ingest.js`: Two-stage FFmpeg RTMP-to-ABR-HLS supervisor (`probeStreamHeader`, `selectAbrTiers`, `buildStage1Args`, `buildStage2Args`, `createIngestSupervisor`) with automatic cleanup and respawn on OBS disconnect.
- `src/server.js`: `node:http` server serving static UI, local `hls.js`, `/hls/master.m3u8` & `/hls/v<n>/*`, SSE `/api/events`, `/api/status`, `/api/auth`, `/api/chat`, and admin endpoints (`/api/admin/obs`, `/api/admin/meta`, `/api/admin/chat*`).
- `src/index.js`: CLI entrypoint + LAN/OBS setup banner + graceful shutdown; `scripts/tunnel.js` helper for free Cloudflare Tunnel launch.
- `public/`: Dark-mode theater player (`index.html`, `styles.css`, `app.js`) with `hls.js` ABR quality selector, Safari native fallback, live stats overlay, standby screen, passcode gate modal, moderated live chat, and Broadcaster Setup modal.

## Left to the Builder
- Visual CSS spacing, icon SVGs, and keyboard shortcuts (`M` mute, `F` fullscreen, `T` theater) in `public/` provided all functional behaviors and accessibility states are implemented.
