'use client';

import React, { createContext, useContext, useMemo, useState } from 'react';
import {
  buildWeddingThemeCssVars,
  DEFAULT_WEDDING_THEME_TOKENS,
  resolveThemeTokens,
  WeddingThemeTokens,
} from '@/weds/lib/themeEngine';

interface WeddingThemeContextValue {
  tokens: WeddingThemeTokens;
  setThemeTokens: (next: Partial<WeddingThemeTokens>, presetKey?: string) => void;
}

const WeddingThemeContext = createContext<WeddingThemeContextValue>({
  tokens: DEFAULT_WEDDING_THEME_TOKENS,
  setThemeTokens: () => {},
});

export function useWeddingTheme() {
  return useContext(WeddingThemeContext);
}

interface WeddingThemeProviderProps {
  initialTokens?: Partial<WeddingThemeTokens> | null;
  presetKey?: string;
  children: React.ReactNode;
}

/**
 * Isolated Wedding OS Theme Provider.
 * Maps locked high-contrast WeddingThemeTokens to `--wed-*` CSS custom properties
 * without touching layout geometry or importing any CRM theme code.
 */
export function WeddingThemeProvider({
  initialTokens,
  presetKey,
  children,
}: WeddingThemeProviderProps) {
  const [tokens, setTokens] = useState<WeddingThemeTokens>(() =>
    resolveThemeTokens(initialTokens, presetKey)
  );

  const cssVars = useMemo(() => buildWeddingThemeCssVars(tokens), [tokens]);

  const value = useMemo<WeddingThemeContextValue>(
    () => ({
      tokens,
      setThemeTokens: (next, nextPresetKey) => {
        setTokens(resolveThemeTokens(next, nextPresetKey || presetKey));
      },
    }),
    [tokens, presetKey]
  );

  return (
    <WeddingThemeContext.Provider value={value}>
      <div
        className="weds-theme-root min-h-[100dvh] w-full transition-colors duration-300"
        data-wed-motif={tokens.motifAsset}
        style={cssVars}
      >
        {children}
      </div>
    </WeddingThemeContext.Provider>
  );
}
