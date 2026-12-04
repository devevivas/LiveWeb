import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  subscribeFullscreenChange,
  subscribeKeyboardShortcuts,
  toggleElementFullscreen,
} from '../platform/browser';
import { readStorage, writeStorage } from '../platform/storage';
import { colors, radii, sharedStyles } from '../styles/theme';
import { formatBitrateKbps, formatHeightLabel } from '../utils/format';
import { HlsVideoPlayer } from './HlsVideoPlayer';
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  FullscreenIcon,
  LiveSyncIcon,
  PauseIcon,
  PipIcon,
  PlayIcon,
  SlidersIcon,
  StatsIcon,
  TheaterIcon,
  VolumeIcon,
} from './Icons';
import { VolumeSlider } from './VolumeSlider';

const VOLUME_STORAGE_KEY = 'liveweb.volume';
const MUTED_STORAGE_KEY = 'liveweb.muted';
const QUALITY_HEIGHT_KEY = 'liveweb.preferredHeight';

function readInitialVolume() {
  const raw = readStorage(VOLUME_STORAGE_KEY, 'local');
  const parsed = Number.parseFloat(raw);
  if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) return parsed;
  return 0.8;
}

function readInitialMuted() {
  return readStorage(MUTED_STORAGE_KEY, 'local') === 'true';
}

function readPreferredHeight() {
  const raw = readStorage(QUALITY_HEIGHT_KEY, 'local');
  if (!raw || raw === 'auto') return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/**
 * Minimalist video stage with unified React Native SVG controls, custom volume slider, and resolution picker.
 */
export function VideoStage({ stream, theater, onToggleTheater }) {
  const status = stream?.status || 'offline';
  const playerRef = useRef(null);
  const frameRef = useRef(null);

  const [qualityState, setQualityState] = useState({
    levels: [],
    currentLevel: -1,
    autoLevelEnabled: true,
  });
  const [preferredHeight, setPreferredHeight] = useState(readPreferredHeight);
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [latencySec, setLatencySec] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(readInitialVolume);
  const [muted, setMuted] = useState(readInitialMuted);
  const [autoplayMuted, setAutoplayMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (status !== 'live') {
      setLatencySec(null);
      setPlaying(false);
      setAutoplayMuted(false);
      return undefined;
    }
    const timer = setInterval(() => {
      const next = playerRef.current?.getLatencySeconds() ?? null;
      setLatencySec(next);
    }, 1000);
    return () => clearInterval(timer);
  }, [status]);

  useEffect(() => subscribeFullscreenChange(setIsFullscreen), []);

  const toggleFullscreen = useCallback(async () => {
    await toggleElementFullscreen(frameRef);
  }, []);

  const handleTogglePlay = useCallback(() => {
    playerRef.current?.togglePlay();
  }, []);

  const handleToggleMute = useCallback(() => {
    const nextMuted = !muted;
    const nextVol = !nextMuted && volume === 0 ? 0.5 : volume;
    setMuted(nextMuted);
    setVolume(nextVol);
    setAutoplayMuted(false);
    writeStorage(MUTED_STORAGE_KEY, String(nextMuted), 'local');
    writeStorage(VOLUME_STORAGE_KEY, String(nextVol), 'local');
    playerRef.current?.setVolume(nextVol);
    playerRef.current?.setMuted(nextMuted);
  }, [muted, volume]);

  const handleVolumeChange = useCallback((nextVal) => {
    const clamped = Math.min(1, Math.max(0, nextVal));
    const nextMuted = clamped === 0;
    setVolume(clamped);
    setMuted(nextMuted);
    setAutoplayMuted(false);
    writeStorage(VOLUME_STORAGE_KEY, String(clamped), 'local');
    writeStorage(MUTED_STORAGE_KEY, String(nextMuted), 'local');
    playerRef.current?.setVolume(clamped);
  }, []);

  const handleVolumeStep = useCallback(
    (delta) => {
      const base = muted ? 0 : volume;
      handleVolumeChange(Math.round((base + delta) * 100) / 100);
    },
    [handleVolumeChange, muted, volume],
  );

  const handleAudioChange = useCallback(({ volume: nextVol, muted: nextMuted }) => {
    if (Number.isFinite(nextVol)) setVolume(nextVol);
    if (typeof nextMuted === 'boolean') setMuted(nextMuted);
  }, []);

  const handlePlaybackState = useCallback(({ playing: nextPlaying }) => {
    setPlaying(Boolean(nextPlaying));
  }, []);

  useEffect(
    () =>
      subscribeKeyboardShortcuts({
        onMute: handleToggleMute,
        onFullscreen: () => void toggleFullscreen(),
        onTheater: onToggleTheater,
        onPlayPause: handleTogglePlay,
        onVolumeStep: handleVolumeStep,
      }),
    [handleToggleMute, handleTogglePlay, handleVolumeStep, onToggleTheater, toggleFullscreen],
  );

  const sortedHlsLevels = useMemo(
    () => [...qualityState.levels].sort((a, b) => b.height - a.height),
    [qualityState.levels],
  );

  const fallbackVariants = useMemo(
    () => [...(stream?.variants || [])].sort((a, b) => (b.height || 0) - (a.height || 0)),
    [stream?.variants],
  );

  const hasHlsLevels = sortedHlsLevels.length > 0;
  const availableOptions = hasHlsLevels ? sortedHlsLevels : fallbackVariants;

  const selectedLevelIndex = useMemo(() => {
    if (!preferredHeight || !hasHlsLevels) return -1;
    const match = sortedHlsLevels.find((lvl) => lvl.height === preferredHeight);
    return match ? match.index : -1;
  }, [hasHlsLevels, preferredHeight, sortedHlsLevels]);

  const activeTierLabel = useMemo(() => {
    if (qualityState.levels.length === 0) {
      return stream?.sourceHeight ? formatHeightLabel(stream.sourceHeight) : 'Auto';
    }
    const active = qualityState.levels.find((lvl) => lvl.index === qualityState.currentLevel);
    const prefix = qualityState.autoLevelEnabled ? 'Auto · ' : '';
    return active ? `${prefix}${formatHeightLabel(active.height)}` : 'Auto';
  }, [qualityState, stream?.sourceHeight]);

  const qualityButtonLabel = useMemo(() => {
    if (!preferredHeight) return 'Auto';
    return formatHeightLabel(preferredHeight);
  }, [preferredHeight]);

  const handleSelectResolution = (option) => {
    if (!option) {
      setPreferredHeight(null);
      writeStorage(QUALITY_HEIGHT_KEY, 'auto', 'local');
      playerRef.current?.setQualityLevel(-1);
      setQualityMenuOpen(false);
      return;
    }
    const nextHeight = option.height || null;
    setPreferredHeight(nextHeight);
    writeStorage(QUALITY_HEIGHT_KEY, nextHeight ? String(nextHeight) : 'auto', 'local');
    if (hasHlsLevels && typeof option.index === 'number') {
      playerRef.current?.setQualityLevel(option.index);
    }
    setQualityMenuOpen(false);
  };

  const standbyBadge = status === 'starting' ? 'OBS Connected' : 'Offline';
  const standbyTitle =
    status === 'starting' ? 'Preparing adaptive stream…' : 'Stream is currently offline';
  const standbyHint =
    status === 'starting'
      ? 'Building 720p–4K HLS segments. Playback starts shortly.'
      : 'Playback starts automatically when OBS Studio goes live.';

  const behindLive = latencySec !== null && latencySec >= 6;
  const volumePercent = muted ? 0 : Math.round(volume * 100);

  return (
    <View style={styles.stageColumn}>
      <View ref={frameRef} style={styles.playerFrame}>
        <HlsVideoPlayer
          ref={playerRef}
          status={status}
          volume={volume}
          muted={muted}
          preferredHeight={preferredHeight}
          onQualityState={setQualityState}
          onPlaybackState={handlePlaybackState}
          onAudioChange={handleAudioChange}
          onAutoplayMuted={setAutoplayMuted}
        />

        {status === 'live' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={playing ? 'Pause stream' : 'Play stream'}
            onPress={handleTogglePlay}
            style={styles.videoTapSurface}
          />
        ) : null}

        {status === 'live' && autoplayMuted ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tap to unmute stream"
            onPress={handleToggleMute}
            style={({ pressed }) => [styles.unmutePill, pressed && sharedStyles.btnPressed]}
          >
            <VolumeIcon size={15} color={colors.text} muted />
            <Text style={styles.unmutePillText}>Tap to unmute</Text>
          </Pressable>
        ) : null}

        {status !== 'live' ? (
          <View style={styles.standbyOverlay}>
            <View style={styles.standbyCard}>
              <View style={styles.standbyBadge}>
                <Text style={styles.standbyBadgeText}>{standbyBadge}</Text>
              </View>
              <Text style={styles.standbyTitle}>{standbyTitle}</Text>
              <Text style={styles.standbyHint}>{standbyHint}</Text>
            </View>
          </View>
        ) : null}

        {showStats ? (
          <View pointerEvents="none" style={styles.statsOverlay}>
            <StatRow
              label="Resolution"
              value={stream?.sourceHeight ? `${stream.sourceWidth}×${stream.sourceHeight}` : '—'}
            />
            <StatRow label="Active Quality" value={activeTierLabel} />
            <StatRow label="Ingest Bitrate" value={formatBitrateKbps(stream?.bitrateKbps)} />
            <StatRow label="Source FPS" value={stream?.fps ? `${stream.fps} fps` : '—'} />
            <StatRow
              label="Live Latency"
              value={latencySec !== null ? `${latencySec.toFixed(1)} s` : '—'}
            />
          </View>
        ) : null}
      </View>

      <View style={styles.controlBar}>
        <View style={styles.controlGroup}>
          <IconControlButton
            label={playing ? 'Pause' : 'Play'}
            disabled={status !== 'live'}
            onPress={handleTogglePlay}
          >
            {playing ? <PauseIcon size={17} /> : <PlayIcon size={17} />}
          </IconControlButton>

          <View style={styles.volumeGroup}>
            <IconControlButton
              label={muted || volume === 0 ? 'Unmute' : 'Mute'}
              onPress={handleToggleMute}
            >
              <VolumeIcon size={17} muted={muted} level={volume} />
            </IconControlButton>
            <VolumeSlider value={volume} muted={muted} onChange={handleVolumeChange} />
            <Text style={styles.volumeReadout}>{`${volumePercent}%`}</Text>
          </View>

          {status === 'live' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={behindLive ? 'Jump to live edge' : 'At live edge'}
              onPress={() => playerRef.current?.jumpToLive()}
              style={({ pressed }) => [
                styles.liveEdgeBtn,
                behindLive && styles.liveEdgeBtnBehind,
                pressed && sharedStyles.btnPressed,
              ]}
            >
              <LiveSyncIcon size={14} color={behindLive ? colors.liveText : colors.muted} />
              <Text style={[styles.liveEdgeText, behindLive && styles.liveEdgeTextBehind]}>
                {behindLive ? 'Jump to Live' : 'Live'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.controlGroup}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Stream quality: ${qualityButtonLabel}`}
            onPress={() => setQualityMenuOpen(true)}
            style={({ hovered, pressed }) => [
              styles.qualityTrigger,
              hovered && sharedStyles.iconBtnHovered,
              pressed && sharedStyles.btnPressed,
            ]}
          >
            <SlidersIcon size={15} color={colors.muted} />
            <Text style={styles.qualityTriggerText}>{qualityButtonLabel}</Text>
            <ChevronDownIcon size={13} color={colors.muted} />
          </Pressable>

          <IconControlButton
            label="Toggle stream stats"
            active={showStats}
            onPress={() => setShowStats((prev) => !prev)}
          >
            <StatsIcon size={17} color={showStats ? colors.accentSoftText : colors.text} />
          </IconControlButton>

          <IconControlButton
            label="Toggle theater mode"
            active={theater}
            onPress={onToggleTheater}
          >
            <TheaterIcon size={17} color={theater ? colors.accentSoftText : colors.text} />
          </IconControlButton>

          <IconControlButton
            label="Toggle picture-in-picture"
            onPress={() => void playerRef.current?.togglePiP()}
          >
            <PipIcon size={17} />
          </IconControlButton>

          <IconControlButton
            label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            active={isFullscreen}
            onPress={() => void toggleFullscreen()}
          >
            <FullscreenIcon
              size={17}
              active={isFullscreen}
              color={isFullscreen ? colors.accentSoftText : colors.text}
            />
          </IconControlButton>
        </View>
      </View>

      <Modal
        transparent
        visible={qualityMenuOpen}
        animationType="fade"
        onRequestClose={() => setQualityMenuOpen(false)}
      >
        <Pressable style={sharedStyles.modalBackdrop} onPress={() => setQualityMenuOpen(false)}>
          <Pressable style={styles.qualityModalCard} onPress={() => {}}>
            <View style={styles.qualityModalHeader}>
              <Text style={styles.qualityModalTitle}>Stream Resolution</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close resolution menu"
                onPress={() => setQualityMenuOpen(false)}
                style={({ hovered, pressed }) => [
                  sharedStyles.iconBtn,
                  hovered && sharedStyles.iconBtnHovered,
                  pressed && sharedStyles.btnPressed,
                ]}
              >
                <CloseIcon size={16} color={colors.muted} />
              </Pressable>
            </View>

            <QualityOption
              label="Auto (Adaptive)"
              sublabel={hasHlsLevels ? activeTierLabel : undefined}
              selected={selectedLevelIndex === -1 && !preferredHeight}
              onPress={() => handleSelectResolution(null)}
            />

            {availableOptions.map((lvl) => {
              const mbps = lvl.bitrate ? `${(lvl.bitrate / 1_000_000).toFixed(1)} Mbps` : undefined;
              const isSelected = preferredHeight === lvl.height || selectedLevelIndex === lvl.index;
              return (
                <QualityOption
                  key={`${lvl.height}-${lvl.index ?? lvl.id ?? ''}`}
                  label={formatHeightLabel(lvl.height)}
                  sublabel={mbps}
                  selected={isSelected}
                  disabled={!hasHlsLevels}
                  onPress={() => handleSelectResolution(lvl)}
                />
              );
            })}

            {!hasHlsLevels ? (
              <Text style={styles.qualityHint}>
                {status === 'live'
                  ? 'Browser native HLS controls adaptive quality automatically.'
                  : 'Resolution options activate automatically once live playback starts.'}
              </Text>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function StatRow({ label, value }) {
  return (
    <View style={styles.statsRow}>
      <Text style={styles.statsLabel}>{label}</Text>
      <Text style={styles.statsValue}>{value}</Text>
    </View>
  );
}

function IconControlButton({ label, active = false, disabled = false, onPress, children }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ hovered, pressed }) => [
        sharedStyles.iconBtn,
        active && sharedStyles.iconBtnActive,
        hovered && !disabled && sharedStyles.iconBtnHovered,
        disabled && styles.controlDisabled,
        pressed && !disabled && sharedStyles.btnPressed,
      ]}
    >
      {children}
    </Pressable>
  );
}

function QualityOption({ label, sublabel, selected, disabled = false, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ hovered, pressed }) => [
        styles.qualityOption,
        selected && styles.qualityOptionSelected,
        hovered && !disabled && sharedStyles.iconBtnHovered,
        disabled && styles.controlDisabled,
        pressed && !disabled && sharedStyles.btnPressed,
      ]}
    >
      <View style={styles.qualityOptionMeta}>
        <Text style={[styles.qualityOptionText, selected && styles.qualityOptionTextSelected]}>
          {label}
        </Text>
        {sublabel ? <Text style={styles.qualitySub}>{sublabel}</Text> : null}
      </View>
      {selected ? <CheckIcon size={16} color={colors.accentSoftText} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stageColumn: {
    flexDirection: 'column',
    gap: 10,
    minWidth: 0,
  },
  playerFrame: {
    position: 'relative',
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#000',
    borderRadius: radii.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  videoTapSurface: {
    ...StyleSheet.absoluteFillObject,
  },
  unmutePill: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.statsBg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  unmutePillText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
  },
  standbyOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(9, 11, 16, 0.92)',
  },
  standbyCard: {
    maxWidth: 420,
    alignItems: 'center',
  },
  standbyBadge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
  standbyBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.muted,
  },
  standbyTitle: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 6,
  },
  standbyHint: {
    color: colors.muted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  statsOverlay: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: colors.statsBg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    minWidth: 210,
    gap: 4,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
  },
  statsLabel: {
    color: colors.muted,
    fontSize: 12,
  },
  statsValue: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  controlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
  },
  controlGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  volumeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginRight: 4,
  },
  volumeReadout: {
    color: colors.muted,
    fontSize: 11,
    minWidth: 32,
    fontVariant: ['tabular-nums'],
  },
  liveEdgeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: 'transparent',
  },
  liveEdgeBtnBehind: {
    borderColor: colors.liveBorder,
    backgroundColor: colors.liveBg,
  },
  liveEdgeText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  liveEdgeTextBehind: {
    color: colors.liveText,
  },
  qualityTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface2,
    marginRight: 2,
  },
  qualityTriggerText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
  },
  controlDisabled: {
    opacity: 0.45,
  },
  qualityModalCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.lg,
    padding: 16,
    gap: 8,
  },
  qualityModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  qualityModalTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  qualityOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: radii.sm,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  qualityOptionSelected: {
    borderColor: colors.accent,
  },
  qualityOptionMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  qualityOptionText: {
    color: colors.text,
    fontSize: 13,
  },
  qualityOptionTextSelected: {
    color: colors.accentSoftText,
    fontWeight: '600',
  },
  qualitySub: {
    color: colors.muted,
    fontSize: 11,
  },
  qualityHint: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 2,
  },
});
