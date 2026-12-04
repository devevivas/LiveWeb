import { StyleSheet } from 'react-native';

export const colors = {
  bg: '#090b10',
  surface: '#10131c',
  surface2: '#161b26',
  border: 'rgba(255, 255, 255, 0.08)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',
  text: '#f1f5f9',
  muted: '#8b95a7',
  accent: '#6366f1',
  accentHover: '#4f46e5',
  accentSoftText: '#c7d2fe',
  author: '#a5b4fc',
  live: '#ef4444',
  liveBg: 'rgba(239, 68, 68, 0.14)',
  liveBorder: 'rgba(239, 68, 68, 0.42)',
  liveText: '#fecaca',
  warn: '#f59e0b',
  warnBg: 'rgba(245, 158, 11, 0.14)',
  warnBorder: 'rgba(245, 158, 11, 0.4)',
  warnText: '#fde68a',
  errorText: '#fca5a5',
  overlay: 'rgba(5, 7, 11, 0.8)',
  statsBg: 'rgba(9, 11, 16, 0.84)',
};

export const radii = {
  sm: 8,
  md: 10,
  lg: 12,
  pill: 999,
};

export const sharedStyles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    gap: 6,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: radii.sm,
    paddingVertical: 8,
    paddingHorizontal: 13,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPressed: {
    opacity: 0.78,
  },
  btnPrimary: {
    backgroundColor: colors.accent,
  },
  btnSecondary: {
    borderColor: colors.border,
  },
  btnAccent: {
    backgroundColor: colors.liveBg,
    borderColor: colors.liveBorder,
  },
  btnGhost: {
    backgroundColor: 'transparent',
    borderColor: colors.border,
  },
  btnGhostActive: {
    borderColor: colors.accent,
    backgroundColor: 'rgba(99, 102, 241, 0.12)',
  },
  btnSm: {
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  btnXs: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  iconBtnActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.16)',
    borderColor: 'rgba(99, 102, 241, 0.45)',
  },
  iconBtnHovered: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  btnText: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '600',
  },
  btnTextSm: {
    fontSize: 12,
  },
  btnTextXs: {
    fontSize: 11,
  },
  btnAccentText: {
    color: colors.liveText,
  },
  btnGhostActiveText: {
    color: colors.accentSoftText,
  },
  input: {
    backgroundColor: colors.surface2,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingVertical: 8,
    paddingHorizontal: 10,
    color: colors.text,
    fontSize: 14,
  },
  errorText: {
    color: colors.errorText,
    fontSize: 12,
    marginTop: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.lg,
    padding: 20,
    gap: 14,
  },
});
