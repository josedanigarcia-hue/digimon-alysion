import { useState, useEffect, useCallback, useMemo } from 'react';
import en from './en.json';
import es from './es.json';
import {
  I18nContext,
  LANG_STORAGE_KEY,
  SUPPORTED_LANGS,
} from './useI18n';

const DICTIONARIES = { en, es };

function detectInitialLang() {
  try {
    const stored = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (stored && SUPPORTED_LANGS.includes(stored)) {
      return stored;
    }
  } catch {
    // localStorage puede no estar disponible (modo privado estricto / sandbox)
  }

  try {
    const browserLang = (window.navigator?.language ?? '').toLowerCase();
    if (browserLang.startsWith('es')) {
      return 'es';
    }
  } catch {
    // Fallback seguro a inglés
  }

  return 'en';
}

function getNestedValue(dictionary, key) {
  if (!dictionary || typeof key !== 'string') return undefined;
  const parts = key.split('.');
  let current = dictionary;
  for (const part of parts) {
    if (current == null || typeof current !== 'object' || !(part in current)) {
      return undefined;
    }
    current = current[part];
  }
  return typeof current === 'string' ? current : undefined;
}

function interpolate(template, params) {
  if (!params || typeof template !== 'string') return template;
  return template.replace(/\{(\w+)\}/g, (match, token) =>
    Object.hasOwn(params, token) && params[token] !== undefined && params[token] !== null
      ? String(params[token])
      : match
  );
}

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(detectInitialLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignora silenciosamente errores de escritura en almacenamiento local
    }
  }, [lang]);

  const setLang = useCallback((nextLang) => {
    if (SUPPORTED_LANGS.includes(nextLang)) {
      setLangState(nextLang);
    }
  }, []);

  const t = useCallback(
    (key, params) => {
      const currentDict = DICTIONARIES[lang] ?? DICTIONARIES.en;
      const raw =
        getNestedValue(currentDict, key) ??
        getNestedValue(DICTIONARIES.en, key) ??
        key;
      return interpolate(raw, params);
    },
    [lang]
  );

  // Resuelve tanto descriptores { key, params } como mensajes literales (ej. errores de tcg-api)
  const resolveMessage = useCallback(
    (descriptor) => {
      if (!descriptor) return '';
      if (typeof descriptor === 'string') return descriptor;
      if (typeof descriptor === 'object') {
        if (descriptor.key) {
          return t(descriptor.key, descriptor.params);
        }
        if (typeof descriptor.message === 'string') {
          return descriptor.message;
        }
      }
      return '';
    },
    [t]
  );

  const locale = lang === 'es' ? 'es-ES' : 'en-US';

  const value = useMemo(
    () => ({
      lang,
      locale,
      setLang,
      t,
      resolveMessage,
    }),
    [lang, locale, setLang, t, resolveMessage]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
