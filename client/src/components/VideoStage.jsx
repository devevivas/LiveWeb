import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, sharedStyles } from '../styles/theme';
import { formatBitrateKbps, formatHeightLabel } from '../utils/format';
import { HlsVideoPlayer } from './HlsVideoPlayer';

/**
 * Video stage with 16:9 HLS player, standby/stats overlays, React Native quality picker, and theater/PiP/fullscreen controls.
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
  const [selectedQuality, setSelectedQuality] = useState(-1);
  const [qualityMenuOpen, setQualityMenuOpen] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [latencySec, setLatencySec] = useState(null);

  useEffect(() => {
    if (status !== 'live') {
      setLatencySec(null);
      setSelectedQuality(-1);
      return undefined;
    }
    const timer = setInterval(() => {
      const next = playerRef.current?.getLatencySeconds() ?? null;
      setLatencySec(next);
    }, 1000);
    return () => clearInterval(timer);
  }, [status]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (frameRef.current?.requestFullscreen) {
        await frameRef.current.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejections
    }
  }, []);

  useEffect(() => {
    const handleKeyDown = (ev) => {
      const target = ev.target;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      const key = ev.key.toLowerCase();
      if (key === 'm') {
        playerRef.current?.toggleMute();
      } else if (key === 'f') {
        void toggleFullscreen();
      } else if (key === 't') {
        onToggleTheater();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onToggleTheater, toggleFullscreen]);

  const sortedLevels = useMemo(
    () => [...qualityState.levels].sort((a, b) => b.height - a.height),
    [qualityState.levels],
  );

  const activeTierLabel = useMemo(() => {
    if (qualityState.levels.length === 0) {
      return stream?.sourceHeight ? formatHeightLabel(stream.sourceHeight) : 'Auto';
    }
    const active = qualityState.levels.find((lvl) => lvl.index === qualityState.currentLevel);
    const prefix = qualityState.autoLevelEnabled ? 'Auto · ' : '';
    return active ? `${prefix}${formatHeightLabel(active.height)}` : 'Auto';
  }, [qualityState, stream?.sourceHeight]);

  const selectedLabel = useMemo(() => {
    if (selectedQuality === -1) return 'Auto';
    const match = sortedLevels.find((lvl) => lvl.index === selectedQuality);
    return match ? formatHeightLabel(match.height) : 'Auto';
  }, [selectedQuality, sortedLevels]);

  const handleSelectQuality = (index) => {
    setSelectedQuality(index);
    setQualityMenuOpen(false);
    playerRef.current?.setQualityLevel(index);
  };

  const standbyBadge = status === 'starting' ? 'OBS Connected' : 'Waiting for OBS';
  const standbyTitle = status === 'starting' ? 'Preparing adaptive stream…' : 'Stream is currently offline';
  const standbyHint =
    status === 'starting'
      ? 'Building 720p–4K HLS segments. Playback starts in a moment.'
      : 'Playback will start automatically as soon as OBS Studio goes live.';

  return (
    <View style={styles.stageColumn}>
      <View ref={frameRef} style={styles.playerFrame}>
        <HlsVideoPlayer ref={playerRef} status={status} onQualityState={setQualityState} />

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
          <Text style={styles.controlLabel}>Quality</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Stream quality"
            onPress={() => setQualityMenuOpen(true)}
            style={({ pressed }) => [
              styles.qualityTrigger,
              pressed && sharedStyles.btnPressed,
            ]}
          >
            <Text style={styles.qualityTriggerText}>{`${selectedLabel} ▾`}</Text>
          </Pressable>
          <Text style={styles.activeTierTag}>{activeTierLabel}</Text>

          {latencySec !== null && latencySec >= 6 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => playerRef.current?.jumpToLive()}
              style={({ pressed }) => [
                sharedStyles.btn,
                sharedStyles.btnAccent,
                sharedStyles.btnSm,
                pressed && sharedStyles.btnPressed,
              ]}
            >
              <Text style={[sharedStyles.btnText, sharedStyles.btnTextSm, sharedStyles.btnAccentText]}>
                Jump to Live
              </Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.controlGroup}>
          <ControlButton
            label="Stats"
            active={showStats}
            onPress={() => setShowStats((prev) => !prev)}
          />
          <ControlButton label="Theater" active={theater} onPress={onToggleTheater} />
          <ControlButton label="PiP" onPress={() => void playerRef.current?.togglePiP()} />
          <ControlButton label="Fullscreen" onPress={() => void toggleFullscreen()} />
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
            <Text style={styles.qualityModalTitle}>Stream Quality</Text>
            <QualityOption
              label="Auto (Adaptive)"
              selected={selectedQuality === -1}
              onPress={() => handleSelectQuality(-1)}
            />
            {sortedLevels.map((lvl) => {
              const mbps = lvl.bitrate ? ` · ${(lvl.bitrate / 1_000_000).toFixed(1)} Mbps` : '';
              return (
                <QualityOption
                  key={lvl.index}
                  label={`${formatHeightLabel(lvl.height)}${mbps}`}
                  selected={selectedQuality === lvl.index}
                  onPress={() => handleSelectQuality(lvl.index)}
                />
              );
            })}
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

function ControlButton({ label, active = false, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        sharedStyles.btn,
        sharedStyles.btnGhost,
        sharedStyles.btnSm,
        active && sharedStyles.btnGhostActive,
        pressed && sharedStyles.btnPressed,
      ]}
    >
      <Text
        style={[
          sharedStyles.btnText,
          sharedStyles.btnTextSm,
          active && sharedStyles.btnGhostActiveText,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function QualityOption({ label, selected, onPress }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.qualityOption,
        selected && styles.qualityOptionSelected,
        pressed && sharedStyles.btnPressed,
      ]}
    >
      <Text style={[styles.qualityOptionText, selected && styles.qualityOptionTextSelected]}>
        {label}
      </Text>
      {selected ? <Text style={styles.qualityCheck}>✓</Text> : null}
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
  standbyOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: 'rgba(11, 13, 18, 0.92)',
  },
  standbyCard: {
    maxWidth: 440,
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
    fontSize: 12,
    color: colors.muted,
  },
  standbyTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  standbyHint: {
    color: colors.muted,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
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
    minWidth: 220,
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
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  controlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
  },
  controlGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  controlLabel: {
    color: colors.muted,
    fontSize: 13,
  },
  qualityTrigger: {
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingVertical: 5,
    paddingHorizontal: 10,
  },
  qualityTriggerText: {
    color: colors.text,
    fontSize: 13,
  },
  activeTierTag: {
    color: colors.muted,
    fontSize: 12,
  },
  qualityModalCard: {
    width: '100%',
    maxWidth: 320,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: 16,
    gap: 8,
  },
  qualityModalTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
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
  qualityOptionText: {
    color: colors.text,
    fontSize: 13,
  },
  qualityOptionTextSelected: {
    color: colors.accentSoftText,
    fontWeight: '600',
  },
  qualityCheck: {
    color: colors.accentSoftText,
    fontWeight: '700',
  },
});
