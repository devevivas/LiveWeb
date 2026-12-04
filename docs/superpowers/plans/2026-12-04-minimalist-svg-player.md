# Minimalist SVG UI/UX & Custom Resolution / Volume Controls Implementation Plan

**Spec:** [2026-12-04-minimalist-svg-player-design.md](file:///Users/emmanuelvivas/Documents/LiveWebsite/docs/superpowers/specs/2026-12-04-minimalist-svg-player-design.md)

## Tasks

- [ ] **Task 1: Platform SVG Primitives & Icon Set**
  - Add `client/src/platform/Svg.web.jsx` and `client/src/platform/Svg.jsx` exposing `Svg`, `Path`, `Rect`, `Circle`, `Line`, `Polyline`, `Polygon`.
  - Create `client/src/components/Icons.jsx` with clean 24×24 stroke SVG icons: Play, Pause, VolumeMuted, VolumeLow, VolumeHigh, Settings/Sliders, Check, ChevronDown, LiveDot/Radio, Stats/Activity, Theater, PictureInPicture, Fullscreen, ExitFullscreen, Send, Trash, Clear/Sweep, ArrowDown, ArrowLeft, Copy, Lock, Unlock, Save, Close.

- [ ] **Task 2: Player Audio, Play/Pause, Resolution Persistence & Keyboard Shortcuts**
  - Remove `controls` attribute from `<video>` in `client/src/platform/HlsVideoSurface.web.jsx`.
  - Expose `playPause()`, `setMuted(muted)`, `setVolume(vol)`, `getAudioState()` / `onAudioState`, `onPlaybackState`, and `onAutoplayMuted` callbacks.
  - Extend `subscribeKeyboardShortcuts` in `client/src/platform/browser.web.js` (and `.js`) for `Space`/`k` (play/pause), `m` (mute), `ArrowUp`/`ArrowDown` (volume ±10%), `f` (fullscreen), `t` (theater).
  - Create `client/src/components/VolumeSlider.jsx` using React Native `View` + `PanResponder` supporting drag & tap seeking from `0` to `1`.

- [ ] **Task 3: Minimalist Theme, TopBar, VideoStage, ChatPanel & ObsConfigPage**
  - Refine `client/src/styles/theme.js` for a calmer minimalist dark palette and subtle borders/icon buttons.
  - Simplify `TopBar.jsx` metadata chips into a single clean inline summary (`1080p · 00:12:40 · 14 watching`).
  - Redesign `VideoStage.jsx` with tap-to-toggle play/pause surface, tap-to-unmute pill when autoplay forces mute, unified minimalist control bar below the frame with SVG icons, `VolumeSlider`, persisted resolution selector (`Auto` + `4K`/`1440p`/`1080p`/`720p` with `stream.variants` fallback), and `Stats`/`Theater`/`PiP`/`Fullscreen` SVG triggers.
  - Update `ChatPanel.jsx` and `ObsConfigPage.jsx` controls to use SVG icons with `accessibilityLabel`.

- [ ] **Task 4: Verify & Make Modular Commits**
  - Run `npm run build`, `npm test`, DOM-isolation `grep` check, and server smoke tests.
  - Commit cleanly in modular chunks on `feat/minimalist-svg-player`.
