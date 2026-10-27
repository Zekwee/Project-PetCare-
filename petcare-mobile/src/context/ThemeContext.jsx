import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform, useColorScheme } from 'react-native';

import { setThemeDark } from '../theme';

const THEME_KEY = 'petcare_theme_mode';
const isWeb = Platform.OS === 'web';

const storage = {
  get: () => (isWeb ? Promise.resolve(globalThis.localStorage?.getItem(THEME_KEY)) : SecureStore.getItemAsync(THEME_KEY)),
  set: (v) => (isWeb ? globalThis.localStorage?.setItem(THEME_KEY, v) : SecureStore.setItemAsync(THEME_KEY, v)),
};

const ThemeContext = createContext({ mode: 'system', isDark: false, setMode: () => {} });

export function ThemeProvider({ children }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState('system');

  useEffect(() => {
    if (isWeb) {
      const q = new URLSearchParams(globalThis.location?.search).get('theme');
      if (q === 'light' || q === 'dark') {
        setModeState(q);
        return;
      }
    }
    storage.get().then((v) => {
      if (v === 'light' || v === 'dark' || v === 'system') setModeState(v);
    }).catch(() => {});
  }, []);

  const isDark = (mode === 'system' ? system : mode) === 'dark';
  useEffect(() => setThemeDark(isDark), [isDark]);

  const setMode = useCallback((m) => {
    setModeState(m);
    storage.set(m).catch(() => {});
  }, []);

  const value = useMemo(() => ({ mode, isDark, setMode }), [mode, isDark, setMode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
