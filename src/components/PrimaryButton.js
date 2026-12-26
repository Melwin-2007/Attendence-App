import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { COLORS, RADII, SPACING } from './theme';

/**
 * Accessible button component (always at least 48x48dp touch target).
 * Supports visual variants mapped to the app theme tokens.
 */
const VARIANT_STYLES = {
  primary: { bg: COLORS.primary, text: COLORS.textInverse, border: COLORS.primaryDark },
  present: { bg: COLORS.present, text: COLORS.textInverse, border: COLORS.present },
  absent: { bg: COLORS.absent, text: COLORS.textInverse, border: COLORS.absent },
  danger: { bg: COLORS.absent, text: COLORS.textInverse, border: COLORS.absent },
  secondary: { bg: COLORS.surface, text: COLORS.textPrimary, border: COLORS.border },
  warning: { bg: COLORS.warningBg, text: COLORS.warningText, border: COLORS.warningBorder },
};

export default function PrimaryButton({
  title,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  style,
  textStyle,
  testID,
  accessibilityLabel,
}) {
  const palette = VARIANT_STYLES[variant] || VARIANT_STYLES.primary;
  // Block presses whenever the button is explicitly disabled OR an async action is running.
  const isBlocked = disabled || loading;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ disabled: isBlocked, busy: loading }}
      disabled={isBlocked}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: isBlocked ? COLORS.disabledBg : palette.bg,
          borderColor: isBlocked ? COLORS.border : palette.border,
          opacity: pressed && !isBlocked ? 0.88 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={isBlocked ? COLORS.disabledText : palette.text} />
      ) : (
        <Text
          style={[
            styles.text,
            { color: isBlocked ? COLORS.disabledText : palette.text },
            textStyle,
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
});
