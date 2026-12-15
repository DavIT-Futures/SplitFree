import * as SecureStore from 'expo-secure-store';
import { Appearance } from 'react-native';

/**
 * Colours of the app. The palette is chosen once at start-up (screens build
 * their styles when they load), so switching it saves the choice and reloads
 * the app.
 */
export type ThemeMode = 'light' | 'dark' | 'system';

const DARK = {
  background: '#0F1B17',
  surface: '#16261F',
  surfaceAlt: '#1D3229',
  border: '#284237',
  text: '#E9F5EF',
  muted: '#8BA89A',
  accent: '#3DDC97',
  onAccent: '#06261A',
  /** Someone owes me. */
  positive: '#3DDC97',
  /** I owe someone. */
  negative: '#FF7A6B',
  warning: '#FFB020',
  error: '#FF5A5F',
};

const LIGHT: typeof DARK = {
  background: '#F4F7F5',
  surface: '#FFFFFF',
  surfaceAlt: '#E7EFEA',
  border: '#D3E0D8',
  text: '#10211A',
  muted: '#5B7468',
  accent: '#12985F',
  onAccent: '#FFFFFF',
  positive: '#12985F',
  negative: '#D2432F',
  warning: '#B86E00',
  error: '#D1343A',
};

const KEY = 'themeMode';

function readMode(): ThemeMode {
  try {
    const v = SecureStore.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'system';
  } catch {
    return 'system';
  }
}

export const themeMode: ThemeMode = readMode();
export const scheme: 'light' | 'dark' =
  themeMode === 'system' ? (Appearance.getColorScheme() === 'dark' ? 'dark' : 'light') : themeMode;
export const colors = { ...(scheme === 'dark' ? DARK : LIGHT) };

/** Saves the choice; the caller reloads the app to apply it. */
export function saveThemeMode(mode: ThemeMode): void {
  SecureStore.setItem(KEY, mode);
}

export const radius = { s: 8, m: 12, l: 16 };
export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24 };
