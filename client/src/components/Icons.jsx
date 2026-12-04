import { Circle, Line, Path, Polygon, Polyline, Rect, Svg } from '../platform/Svg';
import { colors } from '../styles/theme';

function IconFrame({ size = 18, children }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      {children}
    </Svg>
  );
}

function strokeProps(color = colors.text, strokeWidth = 1.8) {
  return {
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };
}

export function PlayIcon({ size = 18, color = colors.text }) {
  return (
    <IconFrame size={size}>
      <Polygon points="6 4 20 12 6 20 6 4" fill={color} {...strokeProps(color, 1.5)} />
    </IconFrame>
  );
}

export function PauseIcon({ size = 18, color = colors.text }) {
  return (
    <IconFrame size={size}>
      <Rect x="6" y="4" width="4" height="16" rx="1" fill={color} />
      <Rect x="14" y="4" width="4" height="16" rx="1" fill={color} />
    </IconFrame>
  );
}

export function VolumeIcon({ size = 18, color = colors.text, muted = false, level = 1 }) {
  const s = strokeProps(color);
  if (muted || level <= 0) {
    return (
      <IconFrame size={size}>
        <Polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" {...s} />
        <Line x1="22" y1="9" x2="16" y2="15" {...s} />
        <Line x1="16" y1="9" x2="22" y2="15" {...s} />
      </IconFrame>
    );
  }
  if (level < 0.5) {
    return (
      <IconFrame size={size}>
        <Polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" {...s} />
        <Path d="M15.54 8.46a5 5 0 0 1 0 7.07" {...s} />
      </IconFrame>
    );
  }
  return (
    <IconFrame size={size}>
      <Polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" {...s} />
      <Path d="M15.54 8.46a5 5 0 0 1 0 7.07" {...s} />
      <Path d="M19.07 4.93a10 10 0 0 1 0 14.14" {...s} />
    </IconFrame>
  );
}

export function SlidersIcon({ size = 17, color = colors.text }) {
  const s = strokeProps(color);
  return (
    <IconFrame size={size}>
      <Line x1="4" y1="21" x2="4" y2="14" {...s} />
      <Line x1="4" y1="10" x2="4" y2="3" {...s} />
      <Line x1="12" y1="21" x2="12" y2="12" {...s} />
      <Line x1="12" y1="8" x2="12" y2="3" {...s} />
      <Line x1="20" y1="21" x2="20" y2="16" {...s} />
      <Line x1="20" y1="12" x2="20" y2="3" {...s} />
      <Line x1="2" y1="14" x2="6" y2="14" {...s} />
      <Line x1="10" y1="8" x2="14" y2="8" {...s} />
      <Line x1="18" y1="16" x2="22" y2="16" {...s} />
    </IconFrame>
  );
}

export function ChevronDownIcon({ size = 14, color = colors.muted }) {
  return (
    <IconFrame size={size}>
      <Polyline points="6 9 12 15 18 9" {...strokeProps(color, 2)} />
    </IconFrame>
  );
}

export function CheckIcon({ size = 16, color = colors.accentSoftText }) {
  return (
    <IconFrame size={size}>
      <Polyline points="20 6 9 17 4 12" {...strokeProps(color, 2.1)} />
    </IconFrame>
  );
}

export function LiveSyncIcon({ size = 16, color = colors.liveText }) {
  const s = strokeProps(color);
  return (
    <IconFrame size={size}>
      <Circle cx="12" cy="12" r="2.5" fill={color} />
      <Path d="M16.24 7.76a6 6 0 0 1 0 8.49" {...s} />
      <Path d="M7.76 16.24a6 6 0 0 1 0-8.49" {...s} />
    </IconFrame>
  );
}

export function StatsIcon({ size = 17, color = colors.text }) {
  return (
    <IconFrame size={size}>
      <Polyline points="22 12 18 12 15 21 9 3 6 12 2 12" {...strokeProps(color)} />
    </IconFrame>
  );
}

export function TheaterIcon({ size = 17, color = colors.text }) {
  const s = strokeProps(color);
  return (
    <IconFrame size={size}>
      <Rect x="2" y="5" width="20" height="14" rx="2" {...s} />
      <Line x1="16" y1="5" x2="16" y2="19" {...s} />
    </IconFrame>
  );
}

export function PipIcon({ size = 17, color = colors.text }) {
  const s = strokeProps(color);
  return (
    <IconFrame size={size}>
      <Rect x="3" y="4" width="18" height="14" rx="2" {...s} />
      <Rect x="12" y="11" width="7" height="5" rx="1" fill={color} />
    </IconFrame>
  );
}

export function FullscreenIcon({ size = 17, color = colors.text, active = false }) {
  const s = strokeProps(color);
  if (active) {
    return (
      <IconFrame size={size}>
        <Polyline points="4 14 10 14 10 20" {...s} />
        <Polyline points="20 10 14 10 14 4" {...s} />
        <Line x1="14" y1="10" x2="21" y2="3" {...s} />
        <Line x1="3" y1="21" x2="10" y2="14" {...s} />
      </IconFrame>
    );
  }
  return (
    <IconFrame size={size}>
      <Polyline points="15 3 21 3 21 9" {...s} />
      <Polyline points="9 21 3 21 3 15" {...s} />
      <Line x1="21" y1="3" x2="14" y2="10" {...s} />
      <Line x1="3" y1="21" x2="10" y2="14" {...s} />
    </IconFrame>
  );
}

export function SendIcon({ size = 16, color = colors.text }) {
  const s = strokeProps(color);
  return (
    <IconFrame size={size}>
      <Line x1="22" y1="2" x2="11" y2="13" {...s} />
      <Polygon points="22 2 15 22 11 13 2 9 22 2" {...s} />
    </IconFrame>
  );
}

export function TrashIcon({ size = 15, color = colors.muted }) {
  const s = strokeProps(color);
  return (
    <IconFrame size={size}>
      <Polyline points="3 6 5 6 21 6" {...s} />
      <Path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" {...s} />
      <Path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" {...s} />
    </IconFrame>
  );
}

export function CloseIcon({ size = 15, color = colors.muted }) {
  const s = strokeProps(color);
  return (
    <IconFrame size={size}>
      <Line x1="18" y1="6" x2="6" y2="18" {...s} />
      <Line x1="6" y1="6" x2="18" y2="18" {...s} />
    </IconFrame>
  );
}

export function ArrowDownIcon({ size = 15, color = colors.text }) {
  const s = strokeProps(color, 2);
  return (
    <IconFrame size={size}>
      <Line x1="12" y1="5" x2="12" y2="19" {...s} />
      <Polyline points="19 12 12 19 5 12" {...s} />
    </IconFrame>
  );
}

export function ArrowLeftIcon({ size = 16, color = colors.text }) {
  const s = strokeProps(color);
  return (
    <IconFrame size={size}>
      <Line x1="19" y1="12" x2="5" y2="12" {...s} />
      <Polyline points="12 19 5 12 12 5" {...s} />
    </IconFrame>
  );
}

export function CopyIcon({ size = 15, color = colors.text }) {
  const s = strokeProps(color);
  return (
    <IconFrame size={size}>
      <Rect x="9" y="9" width="13" height="13" rx="2" {...s} />
      <Path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" {...s} />
    </IconFrame>
  );
}

export function LockIcon({ size = 15, color = colors.text, unlocked = false }) {
  const s = strokeProps(color);
  if (unlocked) {
    return (
      <IconFrame size={size}>
        <Rect x="3" y="11" width="18" height="11" rx="2" {...s} />
        <Path d="M7 11V7a5 5 0 0 1 9.9-1" {...s} />
      </IconFrame>
    );
  }
  return (
    <IconFrame size={size}>
      <Rect x="3" y="11" width="18" height="11" rx="2" {...s} />
      <Path d="M7 11V7a5 5 0 0 1 10 0v4" {...s} />
    </IconFrame>
  );
}

export function SaveIcon({ size = 15, color = colors.text }) {
  const s = strokeProps(color);
  return (
    <IconFrame size={size}>
      <Path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" {...s} />
      <Polyline points="17 21 17 13 7 13 7 21" {...s} />
      <Polyline points="7 3 7 8 15 8" {...s} />
    </IconFrame>
  );
}
