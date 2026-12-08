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
  setActiveLocale: (locale: string) => void;
  t: (key: keyof WeddingUiDictionary) => string;
}

const WeddingLocaleContext = createContext<WeddingLocaleContextValue>({
  activeLocale: 'en',
  activeScript: 'en',
  enabledPills: getEnabledLocalePills(['en', 'hi']),
  dict: enFallback,
  setActiveLocale: () => {},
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
      setActiveLocale,
      t,
    }),
    [activeLocale, activeScript, enabledPills, dict, setActiveLocale, t]
  );

  return (
    <WeddingLocaleContext.Provider value={value}>
      <div style={{ fontFamily: getFontFamilyForScript(activeScript) }}>{children}</div>
    </WeddingLocaleContext.Provider>
  );
}
