import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radii, sharedStyles } from '../styles/theme';
import { formatDuration, formatHeightLabel } from '../utils/format';

/**
 * Top bar displaying stream status, title/subtitle, resolution/uptime/viewer chips, and Broadcaster Setup button.
 * @param {{ stream: object | null, onOpenSetup: () => void }} props
 */
export function TopBar({ stream, onOpenSetup }) {
  const status = stream?.status || 'offline';
  const [uptimeText, setUptimeText] = useState('00:00:00');
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (status !== 'live') {
      pulseAnim.setValue(1);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 0.35, duration: 800, useNativeDriver: false }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulseAnim, status]);

  useEffect(() => {
    if (!stream?.startedAt) {
      setUptimeText('00:00:00');
      return undefined;
    }
    const update = () => setUptimeText(formatDuration(Date.now() - stream.startedAt));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [stream?.startedAt]);

  const statusLabel = status === 'live' ? 'LIVE' : status === 'starting' ? 'CONNECTING' : 'OFFLINE';
  const pillStyle =
    status === 'live'
      ? styles.pillLive
      : status === 'starting'
        ? styles.pillStarting
        : styles.pillOffline;
  const pillTextStyle =
    status === 'live'
      ? styles.pillTextLive
      : status === 'starting'
        ? styles.pillTextStarting
        : styles.pillTextOffline;
  const dotColor =
    status === 'live' ? colors.live : status === 'starting' ? colors.warn : colors.muted;

  const resolutionLabel = stream?.sourceHeight
    ? stream.variants?.length > 1
      ? `Up to ${formatHeightLabel(stream.sourceHeight)}`
      : formatHeightLabel(stream.sourceHeight)
    : null;

  return (
    <View style={styles.topbar}>
      <View style={styles.titleGroup}>
        <View style={[styles.statusPill, pillStyle]}>
          <Animated.View
            style={[
              styles.statusDot,
              { backgroundColor: dotColor, opacity: status === 'live' ? pulseAnim : 1 },
            ]}
          />
          <Text style={[styles.statusText, pillTextStyle]}>{statusLabel}</Text>
        </View>

        <View style={styles.titleStack}>
          <Text accessibilityRole="header" style={styles.title} numberOfLines={1}>
            {stream?.title || 'Live OBS Broadcast'}
          </Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {stream?.subtitle || 'Streaming directly from OBS Studio'}
          </Text>
        </View>
      </View>

      <View style={styles.metaGroup}>
        {resolutionLabel ? (
          <View style={styles.metaChip}>
            <Text style={styles.metaChipText}>{resolutionLabel}</Text>
          </View>
        ) : null}

        {stream?.startedAt ? (
          <View style={styles.metaChip}>
            <Text style={styles.metaChipText}>{uptimeText}</Text>
          </View>
        ) : null}

        <View style={styles.metaChip}>
          <Text style={styles.metaChipText}>{`${stream?.viewerCount ?? 0} watching`}</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={onOpenSetup}
          style={({ pressed }) => [
            sharedStyles.btn,
            sharedStyles.btnSecondary,
            pressed && sharedStyles.btnPressed,
          ]}
        >
          <Text style={sharedStyles.btnText}>Broadcaster Setup</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  topbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 14,
    paddingVertical: 12,
    paddingHorizontal: 20,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    flexShrink: 1,
    minWidth: 0,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingVertical: 5,
    paddingHorizontal: 11,
    borderRadius: radii.pill,
    borderWidth: 1,
  },
  pillOffline: {
    backgroundColor: colors.surface2,
    borderColor: colors.border,
  },
  pillStarting: {
    backgroundColor: colors.warnBg,
    borderColor: colors.warnBorder,
  },
  pillLive: {
    backgroundColor: colors.liveBg,
    borderColor: colors.liveBorder,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  pillTextOffline: {
    color: colors.text,
  },
  pillTextStarting: {
    color: colors.warnText,
  },
  pillTextLive: {
    color: colors.liveText,
  },
  titleStack: {
    flexShrink: 1,
    minWidth: 0,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    lineHeight: 21,
  },
  subtitle: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 2,
  },
  metaGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaChip: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  metaChipText: {
    color: colors.muted,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
