/**
 * Web SVG primitives for rendering crisp vector icons inside React Native Web components.
 */
export function Svg({ width = 18, height = 18, viewBox = '0 0 24 24', fill = 'none', style, children }) {
  return (
    <svg
      width={width}
      height={height}
      viewBox={viewBox}
      fill={fill}
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0, ...style }}
    >
      {children}
    </svg>
  );
}

export function Path(props) {
  return <path {...props} />;
}

export function Circle(props) {
  return <circle {...props} />;
}

export function Rect(props) {
  return <rect {...props} />;
}

export function Line(props) {
  return <line {...props} />;
}

export function Polyline(props) {
  return <polyline {...props} />;
}

export function Polygon(props) {
  return <polygon {...props} />;
}
