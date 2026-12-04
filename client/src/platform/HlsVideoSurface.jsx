import { forwardRef, useImperativeHandle } from 'react';
import { View } from 'react-native';

/**
 * Fallback video surface placeholder for non-web React Native runtimes.
 */
export const HlsVideoSurface = forwardRef(function HlsVideoSurface(_, ref) {
  useImperativeHandle(ref, () => ({
    togglePlay() {},
    setQualityLevel() {},
    jumpToLive() {},
    toggleMute() {},
    setVolume() {},
    setMuted() {},
    async togglePiP() {},
    getLatencySeconds() {
      return null;
    },
  }));

  return <View style={{ flex: 1, backgroundColor: '#000' }} />;
});
