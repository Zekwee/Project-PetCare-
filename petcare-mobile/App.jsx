import {
  Manrope_400Regular,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/manrope';
import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider, focusManager, onlineManager } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import ErrorBoundary from './src/components/ErrorBoundary';
import SplashIntro from './src/components/SplashIntro';
import { AuthProvider } from './src/context/AuthContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import AppNavigator from './src/navigation/AppNavigator';
import { colors } from './src/theme';
import { DialogHost } from './src/utils/dialog';

onlineManager.setEventListener((setOnline) => NetInfo.addEventListener((state) => setOnline(!!state.isConnected)));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: (count, error) => (error?.response ? false : count < 2),
    },
  },
});

export default function App() {
  const [fontsLoaded] = useFonts({ Manrope_400Regular, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold });

  useEffect(() => {
    if (Platform.OS === 'web') {
      const style = document.createElement('style');
      style.textContent =
        '[tabindex]:focus-visible,button:focus-visible,input:focus-visible,[role="button"]:focus-visible,[role="checkbox"]:focus-visible,[role="tab"]:focus-visible{outline:3px solid #C2410C !important;outline-offset:2px}';
      document.head.appendChild(style);
      return () => style.remove();
    }
    const sub = AppState.addEventListener('change', (status) => focusManager.setFocused(status === 'active'));
    return () => sub.remove();
  }, []);

  // Same terracotta as the splash's first frame, so font loading never flashes a different screen.
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: '#9A3412' }} />;

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <AuthProvider>
            <Root />
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const { isDark } = useTheme();
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={{ flex: 1, backgroundColor: colors.neutral }}>
        <View style={{ flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: colors.cream }}>
          <ErrorBoundary>
            <AppNavigator />
            <DialogHost />
            <SplashIntro />
          </ErrorBoundary>
        </View>
      </View>
    </>
  );
}
