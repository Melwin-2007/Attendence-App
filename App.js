import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import ErrorBanner from './src/components/ErrorBanner';
import LoadingState from './src/components/LoadingState';
import { COLORS, SPACING } from './src/components/theme';
import AppNavigator from './src/navigation/AppNavigator';
import { initServices } from './src/services';

/**
 * Root app component.
 * Opens the local SQLite database on startup before showing any screens.
 * If opening fails, displays a safe retry screen without deleting existing data.
 */
export default function App() {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState('');

  const bootstrap = useCallback(async () => {
    setInitError('');
    setReady(false);
    const res = await initServices();
    if (!res.ok) {
      setInitError(res.error.message);
      return;
    }
    setReady(true);
  }, []);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  return (
    <SafeAreaProvider>
      {ready ? (
        <AppNavigator />
      ) : (
        <View style={styles.splash}>
          {initError ? (
            <ErrorBanner
              message={initError}
              detail="Your existing data was not deleted. Tap Try Again."
              onRetry={bootstrap}
            />
          ) : (
            <LoadingState message="Opening offline attendance database..." />
          )}
        </View>
      )}
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    justifyContent: 'center',
    padding: SPACING.lg,
    backgroundColor: COLORS.background,
  },
});
