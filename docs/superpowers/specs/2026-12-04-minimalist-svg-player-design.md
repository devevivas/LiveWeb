# Minimalist SVG UI/UX & Custom Resolution / Volume Controls Design

**Issues:** `#3` (Minimalist & simple UI/UX redesign with SVG icon controls) & `#4` (User resolution selector and custom sound volume control)

## Intent & Why
Turn LiveWeb's React Native Web interface into a quiet, distraction-free viewing surface powered by crisp SVG icons instead of text/Unicode labels, remove browser default `<video controls>` chrome, and give viewers reliable resolution switching and smooth sound volume control across desktop and mobile browsers.

## Goals, Non-Goals, and Anti-Goals
- **Goals:**
  - Minimalist dark aesthetic in `client/src/styles/theme.js` with softer borders, reduced persistent chip clutter, and tighter spacing.
  - Platform-isolated SVG primitives (`client/src/platform/Svg.web.jsx` + `Svg.jsx`) and a unified 24×24 stroke SVG icon library (`client/src/components/Icons.jsx`).
  - Custom React Native video control bar directly below the 16:9 frame (`Play/Pause`, `Mute/Volume` + `VolumeSlider`, `Live Edge / Jump to Live`, `Resolution` menu, `Stats`, `Theater`, `PiP`, `Fullscreen`), plus tap/click-on-video play/pause and a subtle tap-to-unmute pill when browser autoplay starts muted.
  - Persisted volume (`0`–`1`), mute state, and preferred resolution height across reconnects/reloads, plus `stream.variants` fallback when `hls.js` levels aren't exposed (e.g., Safari native HLS or before manifest parse).
  - Replace all text/Unicode action labels across `ChatPanel.jsx`, `ObsConfigPage.jsx`, and `VideoStage.jsx` with accessible SVG icons (`accessibilityRole="button"`, `accessibilityLabel`).
- **Non-Goals:** Adding external icon/slider packages (`react-native-svg` or `lucide-react-native`), adding live timeline scrubbing for VOD, or altering backend RTMP/HLS APIs.
- **Anti-Goals:** Clashing native `<video controls>` bars, blocking the video frame with permanent overlays, or breaking keyboard input inside `TextInput` fields.

## Approaches Considered
1. **Platform SVG Adapter (`Svg.web.jsx`) + Custom React Native `PanResponder` Volume Slider (Selected):** Zero extra npm dependencies (`0 kB` vendor bloat, guaranteed React `19.3.1` + Vite `8` compatibility), custom 24×24 SVG icon components, and a touch/mouse-friendly React Native slider track.
2. **Third-party `react-native-svg` + `lucide-react-native` + slider package:** Larger vendor bundle and potential React 19 / Vite 8 ESM friction.
