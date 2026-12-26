/**
 * Shared light-theme design tokens for the Attendance App (Member C UI).
 *
 * All foreground/background pairs meet WCAG AA contrast requirements:
 * - textPrimary (#0F172A) on white (#FFFFFF) / background (#F8FAFC): > 16:1
 * - textSecondary (#475569) on white (#FFFFFF): ~7.5:1
 * - white text on primary (#4F46E5): ~6.3:1
 * - white text on present (#15803D): ~5.1:1
 * - white text on absent (#DC2626): ~4.83:1
 * - white text on warning (#B45309): ~5.0:1
 */
export const COLORS = Object.freeze({
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceAlt: '#E2E8F0',
  border: '#CBD5E1',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textInverse: '#FFFFFF',
  primary: '#4F46E5',
  primaryDark: '#4338CA',
  primarySoft: '#EEF2FF',
  present: '#15803D',
  presentSoft: '#DCFCE7',
  presentText: '#14532D',
  absent: '#DC2626',
  absentSoft: '#FEE2E2',
  absentText: '#991B1B',
  warning: '#B45309',
  warningBg: '#FEF3C7',
  warningBorder: '#B45309',
  warningText: '#78350F',
  errorBg: '#FEE2E2',
  errorBorder: '#DC2626',
  errorText: '#991B1B',
  successBg: '#DCFCE7',
  successBorder: '#15803D',
  successText: '#14532D',
  disabledBg: '#CBD5E1',
  disabledText: '#475569',
});

export const SPACING = Object.freeze({
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
});

export const RADII = Object.freeze({
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999,
});

/**
 * Shared layout limits so screens look clean on both phones and wide desktop/tablet windows.
 */
export const LAYOUT = Object.freeze({
  maxWidth: 840,
});
