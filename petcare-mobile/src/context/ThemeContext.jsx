import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { isThemeDark, setThemeDark } from '../theme';

const THEME_KEY = 'petcare_theme_mode';
const isWeb = Platform.OS === 'web';

const storage = {
  get: () => (isWeb ? Promise.resolve(globalThis.localStorage?.getItem(THEME_KEY)) : SecureStore.getItemAsync(THEME_KEY)),
  set: (v) => (isWeb ? globalThis.localStorage?.setItem(THEME_KEY, v) : SecureStore.setItemAsync(THEME_KEY, v)),
};

const ThemeContext = createContext({ mode: 'system', isDark: false, setMode: () => {} });

export function ThemeProvider({ children }) {
  const system = useColorScheme();
  // Web preview helper: ?theme=dark|light overrides the stored preference.
  const forced = isWeb ? new URLSearchParams(globalThis.location?.search).get('theme') : null;
  const [mode, setModeState] = useState(() => {
    const m = forced === 'light' || forced === 'dark' ? forced : 'system';
    // Apply immediately so the first frame already uses the resolved palette.
    setThemeDark((m === 'system' ? system : m) === 'dark');
    return m;
  });

  useEffect(() => {
    if (forced === 'light' || forced === 'dark') return;
    storage.get().then((v) => {
      if (v === 'light' || v === 'dark' || v === 'system') setModeState(v);
    }).catch(() => {});
  }, [forced]);

  const isDark = (mode === 'system' ? system : mode) === 'dark';
  // Set synchronously during render — the flag must be flipped BEFORE children
  // paint, or they read the stale palette for one frame (or forever, if frozen).
  if (isThemeDark() !== isDark) setThemeDark(isDark);

  const setMode = useCallback((m) => {
    setModeState(m);
    storage.set(m).catch(() => {});
  }, []);

  const value = useMemo(() => ({ mode, isDark, setMode }), [mode, isDark, setMode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);

// Subscribes a screen/component to theme flips — consumers re-render on context
// change even when navigator memoization blocks the parent re-render chain.
export const themed = (Component) => {
  const Wrapped = (props) => {
    useTheme();
    return <Component {...props} />;
  };
  Wrapped.displayName = `themed(${Component.displayName ?? Component.name ?? 'Component'})`;
  return Wrapped;
};
