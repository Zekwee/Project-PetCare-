import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { CalendarDays, Home, PawPrint, ScanLine, User } from 'lucide-react-native';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import FloatingTabBar from '../components/FloatingTabBar';
import PawFab from '../components/PawFab';
import { ErrorState, OfflineBanner } from '../components/ui';
import { AssistantProvider } from '../context/AssistantContext';
import { useAuth } from '../context/AuthContext';
import { themed, useTheme } from '../context/ThemeContext';
import AuthScreen from '../screens/AuthScreen';
import VerifyEmailScreen from '../screens/VerifyEmailScreen';
import CareScreen from '../screens/CareScreen';
import HomeScreen from '../screens/HomeScreen';
import PetDetailScreen from '../screens/PetDetailScreen';
import ProfileScreen from '../screens/ProfileScreen';
import RewardsScreen from '../screens/RewardsScreen';
import ScanScreen from '../screens/ScanScreen';
import ScheduleScreen from '../screens/ScheduleScreen';
import PawAiScreen from '../screens/PawAiScreen';
import { errorMessage } from '../services/api';
import { isExpoGoAndroid } from '../services/push';
import { colors } from '../theme';
import { navigate, navigationRef } from './navigationRef';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const ICONS = { Home, Schedule: CalendarDays, Scan: ScanLine, 'Paw AI': PawPrint, Profile: User };

// Theme consumers wrapped once at module scope — context updates reach them
// even though React Navigation memoizes screen descriptors/tabBar internals.
const ThemedTabBar = themed(FloatingTabBar);
const ThemedPawFab = themed(PawFab);
const ThemedOfflineBanner = themed(OfflineBanner);
const ThemedHome = themed(HomeScreen);
const ThemedSchedule = themed(ScheduleScreen);
const ThemedScan = themed(ScanScreen);
const ThemedPawAi = themed(PawAiScreen);
const ThemedProfile = themed(ProfileScreen);
const ThemedPetDetail = themed(PetDetailScreen);
const ThemedCare = themed(CareScreen);
const ThemedRewards = themed(RewardsScreen);

const renderTabBar = (props) => <ThemedTabBar {...props} icons={ICONS} />;

function Tabs() {
  useTheme(); // keeps sceneStyle colors fresh across theme flips
  return (
    <View style={{ flex: 1 }}>
      <Tab.Navigator
        tabBar={renderTabBar}
        screenOptions={{
          headerShown: false,
          // Mount only HomeScreen on boot so the Splash -> Home choreography runs at 60/120fps with zero background screen mount stutter.
          lazy: true,
          // Instant swap — the gliding pill already carries the transition feel.
          animation: 'none',
          sceneStyle: { backgroundColor: colors.cream },
        }}>
        <Tab.Screen name="Home" component={ThemedHome} />
        <Tab.Screen name="Schedule" component={ThemedSchedule} />
        <Tab.Screen name="Scan" component={ThemedScan} />
        <Tab.Screen name="Paw AI" component={ThemedPawAi} />
        <Tab.Screen name="Profile" component={ThemedProfile} />
      </Tab.Navigator>
      <ThemedPawFab />
    </View>
  );
}

function useNotificationNavigation() {
  useEffect(() => {
    const Notifications = Platform.OS === 'web' || isExpoGoAndroid ? null : require('expo-notifications');
    if (!Notifications) return undefined;
    const handle = (response) => {
      const data = response?.notification?.request?.content?.data ?? {};
      if (data.screen === 'pet' && data.pet_id) navigate('PetDetail', { petId: data.pet_id });
      else if (data.screen === 'schedule') navigate('Tabs', { screen: 'Schedule', params: data.date ? { date: data.date } : undefined });
      else if (data.screen === 'household') navigate('Tabs', { screen: 'Profile' });
      else if (data.screen === 'rewards') navigate('Rewards');
    };
    const sub = Notifications.addNotificationResponseReceivedListener(handle);
    // Cold start: app was killed and opened by tapping a notification.
    Notifications.getLastNotificationResponseAsync().then((r) => r && handle(r)).catch(() => {});
    return () => sub.remove();
  }, []);
}

function SignedIn() {
  useTheme(); // keeps contentStyle colors fresh across theme flips
  useNotificationNavigation();
  return (
    <AssistantProvider>
      <ThemedOfflineBanner />
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream } }}>
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen name="PetDetail" component={ThemedPetDetail} />
        <Stack.Screen name="Care" component={ThemedCare} />
        <Stack.Screen name="Rewards" component={ThemedRewards} />
      </Stack.Navigator>
    </AssistantProvider>
  );
}

export default function AppNavigator() {
  const { status, bootError, retry } = useAuth();

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream }}>
        <ActivityIndicator size="large" color={colors.orange} />
      </View>
    );
  }
  if (status === 'error') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.cream }}>
        <ErrorState message={errorMessage(bootError)} onRetry={retry} />
      </View>
    );
  }

  return (
    <NavigationContainer ref={navigationRef}>
      {status === 'in' ? (
        <SignedIn />
      ) : status === 'verify' ? (
        <View style={{ flex: 1 }}>
          <ThemedOfflineBanner />
          <VerifyEmailScreen />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <ThemedOfflineBanner />
          <AuthScreen />
        </View>
      )}
    </NavigationContainer>
  );
}
