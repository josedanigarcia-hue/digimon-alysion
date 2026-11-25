import { createContext, useContext } from 'react';

export const SUPPORTED_LANGS = ['en', 'es'];
export const LANG_STORAGE_KEY = 'alysion_lang';

export const I18nContext = createContext(null);

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n debe usarse dentro de un I18nProvider.');
  }
  return context;
}
