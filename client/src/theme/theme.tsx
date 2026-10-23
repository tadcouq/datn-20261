import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';
import { getSetting, setSetting } from '../db/settings.repository';
import { lightColors, darkColors, type ThemeColors } from './colors';

export type ThemeMode = 'system' | 'light' | 'dark';
interface ThemeValue { mode: ThemeMode; dark: boolean; colors: ThemeColors; setMode: (mode: ThemeMode) => Promise<void> }
const ThemeContext = createContext<ThemeValue | null>(null);
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');
  useEffect(() => {
    void getSetting('themeMode').then((value) => {
      if (value === 'light' || value === 'dark' || value === 'system') {
        setModeState(value);
        if (Platform.OS !== 'web') Appearance.setColorScheme(value === 'system' ? 'unspecified' : value);
      }
    }).catch(() => undefined);
  }, []);
  const dark = mode === 'dark' || (mode === 'system' && system === 'dark');
  async function setMode(value: ThemeMode) {
    await setSetting('themeMode', value);
    if (Platform.OS !== 'web') Appearance.setColorScheme(value === 'system' ? 'unspecified' : value);
    setModeState(value);
  }
  return <ThemeContext.Provider value={{ mode, dark, colors: dark ? darkColors : lightColors, setMode }}>{children}</ThemeContext.Provider>;
}
export function useAppTheme(): ThemeValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('Missing AppThemeProvider');
  return value;
}
export function useThemedStyles<T>(factory: (colors: ThemeColors) => T): T {
  const { colors } = useAppTheme();
  return useMemo(() => factory(colors), [factory, colors]);
}
