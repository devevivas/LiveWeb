import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Hls from 'hls.js';

const HLS_URL = '/hls/master.m3u8';

/**
 * Adaptive HLS video player inside a React Native View container using hls.js and Safari native fallback.
 */
export const HlsVideoPlayer = forwardRef(function HlsVideoPlayer(
  { status, onQualityState },
  ref,
) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const retryTimerRef = useRef(null);
  const statusRef = useRef(status);
  statusRef.current = status;

  const syncQualityState = () => {
    const hls = hlsRef.current;
    if (!hls || !hls.levels) {
      onQualityState({ levels: [], currentLevel: -1, autoLevelEnabled: true });
      return;
    }
    onQualityState({
      levels: hls.levels.map((lvl, index) => ({
        index,
        height: lvl.height || 0,
        bitrate: lvl.bitrate || 0,
      })),
      currentLevel: hls.currentLevel,
      autoLevelEnabled: hls.autoLevelEnabled,
    });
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
    onQualityState({ levels: [], currentLevel: -1, autoLevelEnabled: true });
  };

  const startPlayback = () => {
    destroyPlayer();
    const video = videoRef.current;
    if (!video) return;

    const srcUrl = `${HLS_URL}?t=${Date.now()}`;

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
        syncQualityState();
        video.play().catch(() => {});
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
              startPlayback();
            }
          }, 1500);
        }
      });
      return;
    }

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = srcUrl;
      video.play().catch(() => {});
    }
  };

  useEffect(() => {
    if (status === 'live') {
      if (!hlsRef.current) {
        startPlayback();
      }
    } else if (status === 'offline') {
      destroyPlayer();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  useEffect(() => () => destroyPlayer(), []);

  useImperativeHandle(ref, () => ({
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
    },
    async togglePiP() {
      const video = videoRef.current;
      if (!video) return;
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
    <View style={styles.container}>
      <video
        ref={videoRef}
        playsInline
        controls
        autoPlay
        muted
        style={videoElementStyle}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000',
  },
});

const videoElementStyle = {
  width: '100%',
  height: '100%',
  display: 'block',
  objectFit: 'contain',
  backgroundColor: '#000',
};
