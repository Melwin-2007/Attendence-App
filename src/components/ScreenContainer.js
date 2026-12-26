import { ScrollView, StyleSheet, View } from 'react-native';

import { COLORS, LAYOUT, SPACING } from './theme';

/**
 * Reusable scrollable page wrapper used by every screen.
 * Keeps content full-width on phones and neatly centered on tablets/desktops.
 */
export default function ScreenContainer({
  children,
  keyboardShouldPersistTaps = 'handled',
  contentContainerStyle,
}) {
  return (
    <ScrollView
      style={styles.scroll}
      keyboardShouldPersistTaps={keyboardShouldPersistTaps}
      contentContainerStyle={styles.outerContent}
    >
      <View style={[styles.inner, contentContainerStyle]}>{children}</View>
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
  inner: {
    width: '100%',
    maxWidth: LAYOUT.maxWidth,
    gap: SPACING.lg,
  },
});
