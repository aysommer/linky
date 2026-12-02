import { platformStorage } from '../data/platform-storage.ts';
import type { ResolvedTheme, ThemePreference } from '../types/theme';

const THEME_KEY = 'linky-theme';

export function readThemePreference(): ThemePreference {
  try {
    const value = platformStorage.getItem(THEME_KEY);
    if (value === 'light' || value === 'dark') return value;
  } catch {
    return 'system';
  }
  return 'system';
}

export function saveThemePreference(preference: ThemePreference) {
  try {
    platformStorage.setItem(THEME_KEY, preference);
  } catch {
    // The current selection still applies when storage is unavailable.
  }
}

export function applySystemTheme(
  mode: ThemePreference = 'system',
  onThemeChange?: (theme: ResolvedTheme) => void,
) {
  const preference = window.matchMedia('(prefers-color-scheme: dark)');

  function updateTheme() {
    const dark = mode === 'system' ? preference.matches : mode === 'dark';
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.classList.toggle('light', !dark);
    onThemeChange?.(dark ? 'dark' : 'light');
  }

  updateTheme();
  if (mode === 'system') preference.addEventListener('change', updateTheme);
  return () => preference.removeEventListener('change', updateTheme);
}
