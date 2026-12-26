import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { COLORS } from '../components/theme';
import ExportScreen from '../screens/ExportScreen';
import HistoryScreen from '../screens/HistoryScreen';
import HomeScreen from '../screens/HomeScreen';
import ImportScreen from '../screens/ImportScreen';
import ReviewScreen from '../screens/ReviewScreen';
import RollCallScreen from '../screens/RollCallScreen';
import SetupScreen from '../screens/SetupScreen';

const Stack = createNativeStackNavigator();

/**
 * Main navigation stack connecting all 7 offline attendance screens.
 * Initial screen is Home so teachers can immediately resume or start roll call.
 */
export default function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Home"
        screenOptions={{
          headerStyle: { backgroundColor: COLORS.primaryDark },
          headerTintColor: COLORS.textInverse,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: COLORS.background },
        }}
      >
        <Stack.Screen name="Home" component={HomeScreen} options={{ title: 'Attendance App' }} />
        <Stack.Screen name="Setup" component={SetupScreen} options={{ title: 'Setup' }} />
        <Stack.Screen name="Import" component={ImportScreen} options={{ title: 'Import Students' }} />
        <Stack.Screen name="RollCall" component={RollCallScreen} options={{ title: 'Roll Call' }} />
        <Stack.Screen name="Review" component={ReviewScreen} options={{ title: 'Review Attendance' }} />
        <Stack.Screen name="History" component={HistoryScreen} options={{ title: 'History' }} />
        <Stack.Screen name="Export" component={ExportScreen} options={{ title: 'Export & Backup' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
