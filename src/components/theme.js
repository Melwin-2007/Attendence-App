/**
 * Shared WCAG AA design tokens for Member C UI.
 * Contrast ratios verified against white (#FFFFFF) / surface (#F9FAFB):
 * - textPrimary (#111827): >16:1
 * - textSecondary (#374151): >9:1
 * - primary (#1D4ED8) + white text: ~6.7:1
 * - present (#15803D) + white text: ~5.1:1
 * - absent (#B91C1C) + white text: ~6.5:1
 */
export const COLORS = Object.freeze({
  background: '#F3F4F6',
  surface: '#FFFFFF',
  surfaceAlt: '#E5E7EB',
  border: '#D1D5DB',
  textPrimary: '#111827',
  textSecondary: '#374151',
  textInverse: '#FFFFFF',
  primary: '#1D4ED8',
  primaryDark: '#1E40AF',
  primarySoft: '#DBEAFE',
  present: '#15803D',
  presentSoft: '#DCFCE7',
  presentText: '#14532D',
  absent: '#B91C1C',
  absentSoft: '#FEE2E2',
  absentText: '#7F1D1D',
  warningBg: '#FEF3C7',
  warningBorder: '#D97706',
  warningText: '#78350F',
  errorBg: '#FEE2E2',
  errorBorder: '#B91C1C',
  errorText: '#7F1D1D',
  successBg: '#DCFCE7',
  successBorder: '#15803D',
  successText: '#14532D',
  disabledBg: '#9CA3AF',
  disabledText: '#1F2937',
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
