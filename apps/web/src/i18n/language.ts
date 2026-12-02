import { platformStorage } from '../data/platform-storage.ts';
import { en } from './en.ts';
import type { MessageKey } from './en';
import { ru } from './ru.ts';

export type Language = 'en' | 'ru';
export type MessageValues = Record<string, string | number>;

const LANGUAGE_KEY = 'linky-language';

export function resolveLanguage(saved: string | null, browserLanguage: string): Language {
  if (saved === 'en' || saved === 'ru') return saved;
  return /^ru(?:-|$)/i.test(browserLanguage) ? 'ru' : 'en';
}

export function readLanguage(): Language {
  let saved: string | null = null;
  try {
    saved = platformStorage.getItem(LANGUAGE_KEY);
  } catch {
    // The browser preference still applies when storage is unavailable.
  }
  return resolveLanguage(saved, window.navigator.language);
}

export function saveLanguage(language: Language) {
  try {
    platformStorage.setItem(LANGUAGE_KEY, language);
  } catch {
    // The current selection still applies when storage is unavailable.
  }
}

export function createTranslator(language: Language) {
  const messages = language === 'ru' ? ru : en;
  return (key: MessageKey, values?: MessageValues) =>
    messages[key].replace(/\{(\w+)\}/g, (match, name: string) => values?.[name]?.toString() ?? match);
}
