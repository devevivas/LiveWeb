# React Native Architecture & Separate OBS Configuration Page Implementation Plan

**Spec:** [2026-12-04-react-native-split-pages-design.md](file:///Users/emmanuelvivas/Documents/LiveWebsite/docs/superpowers/specs/2026-12-04-react-native-split-pages-design.md)

## Tasks

- [ ] **Task 1: Fix Stage 2 ingest buffering in `src/ingest.js`**
  - Update `proc1.stdout` `'data'` listener to check `if (!stage2)` instead of `if (!stage2Launched)` so chunks arriving during `await fs.mkdir(...)` are buffered into `pendingChunks` and flushed into `proc2.stdin`.
  - Verify `npm test` passes all 13 existing tests.

- [ ] **Task 2: Add `/obs` & `/setup` route support to `src/server.js` & `src/index.js`**
  - Update `handlePublicAsset` in `src/server.js` to serve `index.html` (`no-cache`) for `/obs` and `/setup` as well as `/`, preserving path-traversal checks and `404` for non-existent assets or unknown paths.
  - Print `OBS Config (Local)` and `OBS Config (LAN)` URLs in `src/index.js`.
  - Add route tests in `test/server.test.js`.

- [ ] **Task 3: Isolate DOM/browser APIs into `client/src/platform/`**
  - Add `storage.web.js`/`storage.js`, `clipboard.web.js`/`clipboard.js`, `browser.web.js`/`browser.js`, `events.web.js`/`events.js`, and `HlsVideoSurface.web.jsx`/`HlsVideoSurface.jsx`.
  - Refactor `HlsVideoPlayer.jsx`, `VideoStage.jsx`, `ChatPanel.jsx`, and `useLiveStream.js` to use only React Native primitives and `client/src/platform/*` modules.

- [ ] **Task 4: Split `ViewerPage` (`/`) and lazy-loaded `ObsConfigPage` (`/obs`)**
  - Create `client/src/pages/ViewerPage.jsx` (clean viewer UI; remove `Broadcaster Setup` button from `TopBar.jsx`).
  - Create `client/src/pages/ObsConfigPage.jsx` (dedicated React Native screen replacing `SetupModal.jsx` with Admin Token auth, copyable OBS RTMP URLs & stream key, ABR/encoder info, live stream metadata editor, live ingest summary, and `← Watch Live Stream` link).
  - Add lightweight History API routing + `React.lazy` / `Suspense` in `client/src/App.jsx`.
  - Configure Vite chunk splitting in `vite.config.js` so `npm run build` completes cleanly without chunk-size warnings.

- [ ] **Task 5: Update `README.md` & verify end-to-end**
  - Update `README.md` to document the `/obs` configuration page and React Native client layout.
  - Run `npm test`, `npm run build`, and smoke-test the HTTP server on `/`, `/obs`, `/setup`, and `/api/status`.
