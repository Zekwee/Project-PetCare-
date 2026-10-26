import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { CalendarDays, Home, ScanLine, Stethoscope, User } from 'lucide-react-native';
import { useEffect } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import FloatingTabBar from '../components/FloatingTabBar';
import PawFab from '../components/PawFab';
import { ErrorState, OfflineBanner } from '../components/ui';
import { AssistantProvider } from '../context/AssistantContext';
import { useAuth } from '../context/AuthContext';
import AuthScreen from '../screens/AuthScreen';
import VerifyEmailScreen from '../screens/VerifyEmailScreen';
import CareScreen from '../screens/CareScreen';
import HomeScreen from '../screens/HomeScreen';
import PetDetailScreen from '../screens/PetDetailScreen';
import ProfileScreen from '../screens/ProfileScreen';
import RewardsScreen from '../screens/RewardsScreen';
import ScanScreen from '../screens/ScanScreen';
import ScheduleScreen from '../screens/ScheduleScreen';
import VetScreen from '../screens/VetScreen';
import { errorMessage } from '../services/api';
import { isExpoGoAndroid } from '../services/push';
import { colors } from '../theme';
import { navigate, navigationRef } from './navigationRef';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const ICONS = { Home, Schedule: CalendarDays, Scan: ScanLine, 'Paw AI': Stethoscope, Profile: User };

const renderTabBar = (props) => <FloatingTabBar {...props} icons={ICONS} />;

function Tabs() {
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
          // Inactive screens stop re-rendering entirely; they unpause instantly on return.
          freezeOnBlur: true,
          sceneStyle: { backgroundColor: colors.cream },
        }}>
        <Tab.Screen name="Home" component={HomeScreen} />
        <Tab.Screen name="Schedule" component={ScheduleScreen} />
        <Tab.Screen name="Scan" component={ScanScreen} />
        <Tab.Screen name="Paw AI" component={VetScreen} />
        <Tab.Screen name="Profile" component={ProfileScreen} />
      </Tab.Navigator>
      <PawFab />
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
  useNotificationNavigation();
  return (
    <AssistantProvider>
      <OfflineBanner />
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.cream } }}>
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen name="PetDetail" component={PetDetailScreen} />
        <Stack.Screen name="Care" component={CareScreen} />
        <Stack.Screen name="Rewards" component={RewardsScreen} />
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
          <OfflineBanner />
          <VerifyEmailScreen />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <OfflineBanner />
          <AuthScreen />
        </View>
      )}
    </NavigationContainer>
  );
}
