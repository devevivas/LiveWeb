import { useMemo, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { colors, radii } from '../styles/theme';

/**
 * Minimalist React Native volume slider supporting tap and drag adjustments from 0 to 1.
 */
export function VolumeSlider({ value = 0.8, muted = false, onChange }) {
  const trackWidthRef = useRef(0);
  const trackPageXRef = useRef(0);
  const trackRef = useRef(null);
  const [dragging, setDragging] = useState(false);

  const effectiveValue = muted ? 0 : Math.min(1, Math.max(0, value));
  const percent = Math.round(effectiveValue * 100);

  const updateFromClientX = (pageX) => {
    const width = trackWidthRef.current;
    if (!width) return;
    const relX = pageX - trackPageXRef.current;
    const ratio = Math.min(1, Math.max(0, relX / width));
    onChange?.(ratio);
  };

  const measureAndUpdate = (pageX) => {
    if (trackRef.current?.measureInWindow) {
      trackRef.current.measureInWindow((x, _y, width) => {
        if (width > 0) {
          trackPageXRef.current = x;
          trackWidthRef.current = width;
        }
        updateFromClientX(pageX);
      });
      return;
    }
    updateFromClientX(pageX);
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (ev) => {
          setDragging(true);
          measureAndUpdate(ev.nativeEvent.pageX);
        },
        onPanResponderMove: (ev) => {
          updateFromClientX(ev.nativeEvent.pageX);
        },
        onPanResponderRelease: () => {
          setDragging(false);
        },
        onPanResponderTerminate: () => {
          setDragging(false);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onChange],
  );

  return (
    <View
      ref={trackRef}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`Volume ${percent}%`}
      accessibilityValue={{ min: 0, max: 100, now: percent }}
      onLayout={(ev) => {
        trackWidthRef.current = ev.nativeEvent.layout.width;
      }}
      style={styles.touchArea}
      {...panResponder.panHandlers}
    >
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${percent}%` }]} />
        <View
          style={[
            styles.thumb,
            dragging && styles.thumbActive,
            { left: `${percent}%` },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  touchArea: {
    width: 78,
    height: 28,
    justifyContent: 'center',
    cursor: 'pointer',
  },
  track: {
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    position: 'relative',
    justifyContent: 'center',
  },
  fill: {
    height: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoftText,
  },
  thumb: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    marginLeft: -6,
    backgroundColor: colors.text,
    borderWidth: 1.5,
    borderColor: colors.bg,
  },
  thumbActive: {
    transform: [{ scale: 1.2 }],
  },
});
