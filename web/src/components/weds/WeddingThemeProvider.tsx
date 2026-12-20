'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
  buildWeddingThemeCssVars,
  DEFAULT_WEDDING_THEME_TOKENS,
  isDarkHexColor,
  resolveThemeTokens,
  WeddingThemeTokens,
} from '@/weds/lib/themeEngine';

interface WeddingThemeContextValue {
  tokens: WeddingThemeTokens;
  setThemeTokens: (next: Partial<WeddingThemeTokens>, presetKey?: string) => void;
}

const WeddingThemeContext = createContext<WeddingThemeContextValue>({
  tokens: DEFAULT_WEDDING_THEME_TOKENS,
  setThemeTokens: () => { },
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

  const setThemeTokens = useCallback(
    (next: Partial<WeddingThemeTokens>, nextPresetKey?: string) => {
      const resolved = resolveThemeTokens(next, nextPresetKey || presetKey);
      setTokens((prev) => {
        const keys = Object.keys(resolved) as Array<keyof WeddingThemeTokens>;
        if (keys.every((k) => prev[k] === resolved[k])) {
          return prev;
        }
        return resolved;
      });
    },
    [presetKey]
  );

  const value = useMemo<WeddingThemeContextValue>(
    () => ({
      tokens,
      setThemeTokens,
    }),
    [tokens, setThemeTokens]
  );

  return (
    <WeddingThemeContext.Provider value={value}>
      <div
        className="weds-theme-root min-h-[100dvh] w-full transition-colors duration-300"
        data-wed-motif={tokens.motifAsset}
        data-wed-dark={isDarkHexColor(tokens.background) ? 'true' : 'false'}
        style={cssVars}
      >
        {children}
      </div>
    </WeddingThemeContext.Provider>
  );
}
