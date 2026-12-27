import { ScrollView, StyleSheet, View } from 'react-native';

import { COLORS, LAYOUT, SPACING } from './theme';

/**
 * Reusable scrollable page wrapper used by every screen.
 * Keeps content full-width on phones and neatly centered on tablets/desktops.
 */
export default function ScreenContainer({
  children,
  keyboardShouldPersistTaps = 'handled',
  compact = false,
  contentContainerStyle,
}) {
  return (
    <ScrollView
      style={styles.scroll}
      keyboardShouldPersistTaps={keyboardShouldPersistTaps}
      contentContainerStyle={[styles.outerContent, compact && styles.outerContentCompact]}
    >
      <View style={[styles.inner, compact && styles.innerCompact, contentContainerStyle]}>
        {children}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  outerContent: {
    flexGrow: 1,
    alignItems: 'center',
    padding: SPACING.lg,
    paddingBottom: SPACING.xxl * 2,
  },
  outerContentCompact: {
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.lg,
  },
  inner: {
    width: '100%',
    maxWidth: LAYOUT.maxWidth,
    gap: SPACING.lg,
  },
  innerCompact: {
    gap: SPACING.md,
  },
});
