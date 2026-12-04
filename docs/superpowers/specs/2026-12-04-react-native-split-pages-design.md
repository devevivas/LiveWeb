# React Native Architecture & Separate OBS Configuration Page Design

**Issues:** `#1` (Ensure the entire website is built on React Native and all functions run smoothly) & `#2` (Separate live stream viewer page from dedicated OBS configuration page)

## Intent & Why
Keep the main website (`/` Viewer Page) focused purely on watching the live OBS broadcast without broadcaster-configuration clutter, move OBS setup and stream metadata management onto a dedicated `/obs` (and `/setup` alias) page, isolate every browser/DOM dependency behind React Native platform modules, optimize Vite chunk splitting for smooth loading, and resolve the failing Stage 2 ingest test.

## Decisions & Calls Made
- **Platform Target (`Option 1` chosen by user):** Keep **Vite + `react-native-web`**, keeping the existing single-command `npm start` Node.js server.
- **Viewer Navigation (`/`):** Remove the `Broadcaster Setup` button from `TopBar` on `/` so viewers see only the live stream and live chat. Print the `/obs` URL alongside the viewer URL in `src/index.js`, and provide a `← Watch Live Stream` link inside `ObsConfigPage`.
- **Platform Isolation (`client/src/platform/`):** Extract all direct `window` / `document` / `navigator` / `<video>` / `EventSource` usage out of shared components and hooks into dedicated `.web.js` / `.web.jsx` platform adapters (with safe `.js` fallbacks).
- **Routing & Code Splitting:** Implement a lightweight React Native History API router supporting `/`, `/obs`, and `/setup`, lazy-load `ObsConfigPage` via `React.lazy`, dynamically import `hls.js` inside `HlsVideoSurface.web.jsx`, and configure `vite.config.js` chunking so no production chunk exceeds 500 kB.
- **Server SPA Fallback:** Update `handlePublicAsset` in `src/server.js` to serve `dist/index.html` with `cache-control: no-cache` for `/`, `/obs`, and `/setup` while keeping path-traversal checks and `404` for unknown paths/assets.
- **Passcode + `/obs` Interaction:** On `/obs`, `PasscodeModal` does not block `ObsConfigPage`; unlocking with `ADMIN_TOKEN` also allows fetching `/api/status` via `Authorization: Bearer <token>`.
- **Ingest Buffering Fix:** In `src/ingest.js`, buffer `proc1.stdout` chunks until `stage2` is assigned (`!stage2` rather than `!stage2Launched`) so chunks emitted while `fs.mkdir` runs are never dropped.
