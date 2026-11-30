import { createContext, useContext } from 'react';

import { createTranslator } from './language';
import type { Language } from './language';

export const LanguageContext = createContext<Language>('en');

export function useTranslation() {
  return createTranslator(useContext(LanguageContext));
}
