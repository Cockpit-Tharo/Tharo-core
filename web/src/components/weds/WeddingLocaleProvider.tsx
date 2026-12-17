'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ensureSelfHostedIndicFontLoaded,
  extractScriptFromLocale,
  getFontFamilyForScript,
  SupportedUiScript,
} from '@/weds/lib/fontLoader';
import {
  getEnabledLocalePills,
  loadUiDictionary,
  LocalePillMeta,
  WeddingUiDictionary,
} from '@/weds/locales/registry';
import enFallback from '@/weds/locales/en.json';

interface WeddingLocaleContextValue {
  activeLocale: string;
  activeScript: SupportedUiScript;
  enabledPills: LocalePillMeta[];
  dict: WeddingUiDictionary;
  largeText: boolean;
  setActiveLocale: (locale: string) => void;
  toggleLargeText: () => void;
  t: (key: keyof WeddingUiDictionary) => string;
}

const WeddingLocaleContext = createContext<WeddingLocaleContextValue>({
  activeLocale: 'en',
  activeScript: 'en',
  enabledPills: getEnabledLocalePills(['en', 'hi']),
  dict: enFallback,
  largeText: false,
  setActiveLocale: () => {},
  toggleLargeText: () => {},
  t: (key) => enFallback[key] || String(key),
});

export function useWeddingLocale() {
  return useContext(WeddingLocaleContext);
}

interface WeddingLocaleProviderProps {
  defaultLocale?: string;
  enabledLocales?: string[];
  initialDictionary?: WeddingUiDictionary;
  children: React.ReactNode;
}

export function WeddingLocaleProvider({
  defaultLocale = 'en',
  enabledLocales = ['en', 'hi'],
  initialDictionary,
  children,
}: WeddingLocaleProviderProps) {
  const [activeLocale, setLocaleState] = useState<string>(defaultLocale);
  const [dict, setDict] = useState<WeddingUiDictionary>(initialDictionary || enFallback);
  const [largeText, setLargeText] = useState<boolean>(false);

  useEffect(() => {
    try {
      if (typeof window !== 'undefined' && window.localStorage.getItem('wed_large_text') === '1') {
        setLargeText(true);
      }
    } catch {
      // ignore storage access issues
    }
  }, []);

  const toggleLargeText = useCallback(() => {
    setLargeText((prev) => {
      const next = !prev;
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('wed_large_text', next ? '1' : '0');
        }
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const activeScript = useMemo(() => extractScriptFromLocale(activeLocale), [activeLocale]);
  const enabledPills = useMemo(() => getEnabledLocalePills(enabledLocales), [enabledLocales]);

  useEffect(() => {
    let cancelled = false;
    ensureSelfHostedIndicFontLoaded(activeScript);
    loadUiDictionary(activeScript)
      .then((loaded) => {
        if (!cancelled) setDict(loaded);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeScript]);

  const setActiveLocale = useCallback((nextLocale: string) => {
    setLocaleState(nextLocale);
    if (typeof document !== 'undefined') {
      document.cookie = `wed_locale=${encodeURIComponent(nextLocale)}; path=/; max-age=${60 * 60 * 24 * 60}; SameSite=Lax`;
    }
  }, []);

  const t = useCallback(
    (key: keyof WeddingUiDictionary) => dict[key] || enFallback[key] || String(key),
    [dict]
  );

  const value = useMemo<WeddingLocaleContextValue>(
    () => ({
      activeLocale,
      activeScript,
      enabledPills,
      dict,
      largeText,
      setActiveLocale,
      toggleLargeText,
      t,
    }),
    [activeLocale, activeScript, enabledPills, dict, largeText, setActiveLocale, toggleLargeText, t]
  );

  return (
    <WeddingLocaleContext.Provider value={value}>
      <div
        className={largeText ? 'weds-large-text' : undefined}
        style={{ fontFamily: getFontFamilyForScript(activeScript) }}
      >
        {children}
      </div>
    </WeddingLocaleContext.Provider>
  );
}
