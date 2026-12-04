import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

const HLS_URL = '/hls/master.m3u8';

function clampVolume(value) {
  if (!Number.isFinite(value)) return 0.8;
  return Math.min(1, Math.max(0, value));
}

/**
 * Web HLS video surface backed by lazy-loaded hls.js and Safari native HLS fallback,
 * synchronized with custom React Native playback, resolution, and volume controls.
 */
export const HlsVideoSurface = forwardRef(function HlsVideoSurface(
  {
    status,
    volume = 0.8,
    muted = false,
    preferredHeight = null,
    onQualityState,
    onPlaybackState,
    onAudioChange,
    onAutoplayMuted,
  },
  ref,
) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const retryTimerRef = useRef(null);
  const statusRef = useRef(status);
  const preferredHeightRef = useRef(preferredHeight);
  const volumeRef = useRef(clampVolume(volume));
  const mutedRef = useRef(Boolean(muted));

  statusRef.current = status;
  preferredHeightRef.current = preferredHeight;
  volumeRef.current = clampVolume(volume);
  mutedRef.current = Boolean(muted);

  const syncQualityState = () => {
    const hls = hlsRef.current;
    if (!hls || !hls.levels) {
      onQualityState?.({ levels: [], currentLevel: -1, autoLevelEnabled: true });
      return;
    }
    onQualityState?.({
      levels: hls.levels.map((lvl, index) => ({
        index,
        height: lvl.height || 0,
        bitrate: lvl.bitrate || 0,
      })),
      currentLevel: hls.currentLevel,
      autoLevelEnabled: hls.autoLevelEnabled,
    });
  };

  const applyAudioProps = (video) => {
    if (!video) return;
    const nextVol = volumeRef.current;
    const nextMuted = mutedRef.current;
    if (Math.abs(video.volume - nextVol) > 0.005) {
      video.volume = nextVol;
    }
    if (video.muted !== nextMuted) {
      video.muted = nextMuted;
    }
  };

  const attemptAutoplay = async (video) => {
    if (!video) return;
    applyAudioProps(video);
    try {
      await video.play();
      onAutoplayMuted?.(false);
    } catch {
      video.muted = true;
      try {
        await video.play();
        onAutoplayMuted?.(true);
        onAudioChange?.({ volume: video.volume, muted: true });
      } catch {
        onPlaybackState?.({ playing: false });
      }
    }
  };

  const destroyPlayer = () => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    const video = videoRef.current;
    if (video) {
      video.removeAttribute('src');
      video.load();
    }
    onPlaybackState?.({ playing: false });
    onQualityState?.({ levels: [], currentLevel: -1, autoLevelEnabled: true });
  };

  const startPlayback = async (isCancelled = () => false) => {
    destroyPlayer();
    const video = videoRef.current;
    if (!video || isCancelled()) return;

    const srcUrl = `${HLS_URL}?t=${Date.now()}`;
    const { default: Hls } = await import('hls.js');
    if (isCancelled() || statusRef.current !== 'live' || !videoRef.current) {
      return;
    }

    if (Hls.isSupported()) {
      const hls = new Hls({
        lowLatencyMode: false,
        liveSyncDurationCount: 2,
        liveMaxLatencyDurationCount: 5,
        backBufferLength: 30,
        enableWorker: true,
      });
      hlsRef.current = hls;
      hls.loadSource(srcUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        const pref = preferredHeightRef.current;
        if (pref && hls.levels?.length) {
          const matchIdx = hls.levels.findIndex((lvl) => lvl.height === pref);
          if (matchIdx !== -1) {
            hls.currentLevel = matchIdx;
          }
        }
        syncQualityState();
        void attemptAutoplay(video);
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, () => {
        syncQualityState();
      });

      hls.on(Hls.Events.ERROR, (_, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
          return;
        }
        if (statusRef.current === 'live') {
          retryTimerRef.current = setTimeout(() => {
            if (statusRef.current === 'live') {
              void startPlayback();
            }
          }, 1500);
        }
      });
      return;
    }

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = srcUrl;
      void attemptAutoplay(video);
    }
  };

  useEffect(() => {
    applyAudioProps(videoRef.current);
  }, [volume, muted]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    const handlePlay = () => onPlaybackState?.({ playing: true });
    const handlePause = () => onPlaybackState?.({ playing: false });
    const handleVolume = () => {
      onAudioChange?.({ volume: video.volume, muted: video.muted });
    };
    video.addEventListener('play', handlePlay);
    video.addEventListener('pause', handlePause);
    video.addEventListener('volumechange', handleVolume);
    return () => {
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('volumechange', handleVolume);
    };
  }, [onAudioChange, onPlaybackState]);

  useEffect(() => {
    let cancelled = false;
    if (status === 'live') {
      if (!hlsRef.current) {
        void startPlayback(() => cancelled);
      }
    } else if (status === 'offline') {
      destroyPlayer();
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  useEffect(() => () => destroyPlayer(), []);

  useImperativeHandle(ref, () => ({
    togglePlay() {
      const video = videoRef.current;
      if (!video || statusRef.current !== 'live') return;
      if (video.paused) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    },
    setQualityLevel(levelIndex) {
      const hls = hlsRef.current;
      if (!hls) return;
      hls.currentLevel = Number.isFinite(levelIndex) ? levelIndex : -1;
      syncQualityState();
    },
    jumpToLive() {
      const video = videoRef.current;
      if (!video || video.seekable.length === 0) return;
      video.currentTime = video.seekable.end(video.seekable.length - 1);
      video.play().catch(() => {});
    },
    toggleMute() {
      const video = videoRef.current;
      if (!video) return;
      video.muted = !video.muted;
      if (!video.muted && video.volume === 0) {
        video.volume = 0.5;
      }
    },
    setVolume(nextVol) {
      const video = videoRef.current;
      const clamped = clampVolume(nextVol);
      if (!video) return;
      video.volume = clamped;
      video.muted = clamped === 0;
    },
    setMuted(nextMuted) {
      const video = videoRef.current;
      if (!video) return;
      video.muted = Boolean(nextMuted);
    },
    async togglePiP() {
      const video = videoRef.current;
      if (!video || typeof document === 'undefined') return;
      try {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
        } else if (document.pictureInPictureEnabled) {
          await video.requestPictureInPicture();
        }
      } catch {
        // Ignore browser PiP rejections
      }
    },
    getLatencySeconds() {
      const video = videoRef.current;
      if (!video || video.seekable.length === 0) return null;
      const liveEdge = video.seekable.end(video.seekable.length - 1);
      return Math.max(0, liveEdge - video.currentTime);
    },
  }));

  return (
    <video
      ref={videoRef}
      playsInline
      autoPlay
      style={videoElementStyle}
    />
  );
});

const videoElementStyle = {
  width: '100%',
  height: '100%',
  display: 'block',
  objectFit: 'contain',
  backgroundColor: '#000',
};
