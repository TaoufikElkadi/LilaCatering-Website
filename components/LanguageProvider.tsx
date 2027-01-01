'use client';

import { createContext, startTransition, use, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { translate, type Dictionary, type Lang } from '@/utils/translate';

// Each language is its own file; a visitor downloads only the one on screen.
const IMPORTS: Record<Lang, () => Promise<{ default: Dictionary }>> = {
  en: () => import('@/utils/locales/en'),
  fr: () => import('@/utils/locales/fr'),
  nl: () => import('@/utils/locales/nl'),
};
const dictionaries: Partial<Record<Lang, Promise<Dictionary>>> = {};

function loadDictionary(lang: Lang): Promise<Dictionary> {
  return (dictionaries[lang] ??= IMPORTS[lang]().then(
    (m) => m.default,
    (error) => {
      delete dictionaries[lang]; // e.g. offline: the next attempt fetches again
      throw error;
    }
  ));
}

// Render nothing: they make the server put the language file in the page's
// <head>, so it downloads together with the other scripts.
const none = () => () => null;
const PRELOAD = {
  en: dynamic(() => import('@/utils/locales/en').then(none)),
  fr: dynamic(() => import('@/utils/locales/fr').then(none)),
  nl: dynamic(() => import('@/utils/locales/nl').then(none)),
};

type LanguageContextType = {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (path: string) => any;
};

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({
  children,
  initialLang,
}: {
  children: ReactNode;
  initialLang?: Lang;
}) {
  const [lang, setLangState] = useState<Lang>(initialLang ?? 'nl');
  const dictionary = use(loadDictionary(lang));
  const Preload = PRELOAD[lang];
  // The current language stays on screen until the new one has arrived.
  const setLang = useCallback((next: Lang) => {
    loadDictionary(next).then(
      () => startTransition(() => setLangState(next)),
      () => {} // offline: keep the current language
    );
  }, []);

  // Persist language so server can align SEO + <html lang> on subsequent requests
  useEffect(() => {
    try {
      document.cookie = `lang=${lang}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
      localStorage.setItem('lang', lang);
    } catch {
      // no-op
    }
  }, [lang]);

  // If server-provided initialLang changes (e.g. via locale route), sync state once.
  useEffect(() => {
    if (initialLang && initialLang !== lang) setLang(initialLang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialLang]);

  const value = useMemo(
    () => ({
      lang,
      setLang,
      t: (path: string) => translate(dictionary, path) ?? '',
    }),
    [lang, setLang, dictionary]
  );

  return (
    <LanguageContext.Provider value={value}>
      <Preload />
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
