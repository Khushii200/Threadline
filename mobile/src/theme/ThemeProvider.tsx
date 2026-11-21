import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const PREF_KEY = 'threadline.appearance';
import { darkRoles, lightRoles, type ColorRoles } from './tokens';

export type SchemePref = 'system' | 'light' | 'dark';

type Theme = {
  scheme: 'light' | 'dark';
  colors: ColorRoles;
  reduceMotion: boolean;
  pref: SchemePref;
  setPref: (p: SchemePref) => void;
};

const ThemeContext = createContext<Theme | null>(null);

export function ThemeProvider({ children, initialPref = 'system' }: { children: React.ReactNode; initialPref?: SchemePref }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<SchemePref>(initialPref);
  const [reduceMotion, setReduceMotion] = useState(false);

  // Remember the appearance choice on this device.
  useEffect(() => {
    AsyncStorage.getItem(PREF_KEY)
      .then((v) => { if (v === 'light' || v === 'dark' || v === 'system') setPrefState(v); })
      .catch(() => undefined);
  }, []);
  const setPref = useCallback((p: SchemePref) => {
    setPrefState(p);
    AsyncStorage.setItem(PREF_KEY, p).catch(() => undefined);
  }, []);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  const scheme: 'light' | 'dark' = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  const value = useMemo<Theme>(
    () => ({ scheme, colors: scheme === 'dark' ? darkRoles : lightRoles, reduceMotion, pref, setPref }),
    [scheme, reduceMotion, pref, setPref],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(ThemeContext);
  if (!t) throw new Error('useTheme must be used inside <ThemeProvider>');
  return t;
}

/** Duration helper: respects Reduce Motion (everything becomes a 140ms crossfade) and the 300ms cap. */
export function useDuration(ms: number) {
  const { reduceMotion } = useTheme();
  return reduceMotion ? 140 : Math.min(ms, 300);
}
