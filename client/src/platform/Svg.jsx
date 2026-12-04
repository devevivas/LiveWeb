import { View } from 'react-native';

/**
 * Fallback SVG primitive stubs for non-web React Native environments.
 */
export function Svg({ width = 18, height = 18, style }) {
  return <View style={[{ width, height }, style]} />;
}

export function Path() {
  return null;
}

export function Circle() {
  return null;
}

export function Rect() {
  return null;
}

export function Line() {
  return null;
}

export function Polyline() {
  return null;
}

export function Polygon() {
  return null;
}
