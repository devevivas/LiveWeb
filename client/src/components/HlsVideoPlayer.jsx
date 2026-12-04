import { forwardRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { HlsVideoSurface } from '../platform/HlsVideoSurface';

/**
 * Adaptive HLS video player container built with React Native View and platform video surface.
 */
export const HlsVideoPlayer = forwardRef(function HlsVideoPlayer(
  { status, onQualityState },
  ref,
) {
  return (
    <View style={styles.container}>
      <HlsVideoSurface ref={ref} status={status} onQualityState={onQualityState} />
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
