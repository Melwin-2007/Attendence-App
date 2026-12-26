import { StyleSheet, Text, View } from 'react-native';

import PrimaryButton from './PrimaryButton';
import { COLORS, RADII, SPACING } from './theme';

export default function ErrorBanner({ message, detail, onRetry, onDismiss, testID }) {
  if (!message) return null;

  return (
    <View
      testID={testID}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={styles.container}
    >
      <Text style={styles.message}>{message}</Text>
      {detail ? <Text style={styles.detail}>{detail}</Text> : null}
      {onRetry || onDismiss ? (
        <View style={styles.actions}>
          {onRetry ? (
            <PrimaryButton title="Try Again" variant="secondary" onPress={onRetry} />
          ) : null}
          {onDismiss ? (
            <PrimaryButton title="Dismiss" variant="secondary" onPress={onDismiss} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: COLORS.errorBg,
    borderColor: COLORS.errorBorder,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  message: {
    color: COLORS.errorText,
    fontSize: 15,
    fontWeight: '700',
  },
  detail: {
    color: COLORS.errorText,
    fontSize: 14,
  },
  actions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    flexWrap: 'wrap',
  },
});
