'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { buildWeddingThemeCssVars, resolveThemeTokens } from '@/weds/lib/themeEngine';
import type { WeddingThemePlugin } from './contract';
import { loadWeddingThemePlugin, resolveRegistryKey } from './registry';
import { mergeDesignerTokens } from './sharedPrimitives';
import type { WeddingCoverThemeProps } from './types';

/**
 * Dynamic `THEME_REGISTRY` Plugin Cover Loader:
 * - Downloads ONLY the active wedding's `WeddingThemePlugin` via dynamic `import()` (0 KB unused bloat).
 * - Applies `customPaletteOverrides`, `customCrestUrl`, and `customCoverBannerUrl` transparently
 *   on top of the active plugin skin with automatic fallback to built-in SVGs.
 */
export function ThemeCoverLoader(props: WeddingCoverThemeProps) {
  const registryKey = resolveRegistryKey(props.cover.themePresetKey);
  const [plugin, setPlugin] = useState<WeddingThemePlugin | null>(null);

  useEffect(() => {
    let active = true;
    loadWeddingThemePlugin(registryKey).then((loaded) => {
      if (active) setPlugin(loaded);
    });
    return () => {
      active = false;
    };
  }, [registryKey]);

  const mergedCssVars = useMemo(() => {
    const base = resolveThemeTokens(props.cover.baseThemeTokens, props.cover.themePresetKey);
    const merged = mergeDesignerTokens(base, props.cover.customPaletteOverrides);
    return buildWeddingThemeCssVars(merged);
  }, [props.cover.baseThemeTokens, props.cover.themePresetKey, props.cover.customPaletteOverrides]);

  if (!plugin) {
    return (
      <div
        style={{
          ...mergedCssVars,
          backgroundColor: 'var(--wed-bg)',
          color: 'var(--wed-ink)',
        }}
        className="min-h-[100dvh] w-full flex items-center justify-center p-6"
      >
        <div className="w-full max-w-xl h-[420px] rounded-[28px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/35 animate-pulse" />
      </div>
    );
  }

  const InviteCoverSkin = plugin.InviteCoverSkin;

  return (
    <div
      style={{
        ...mergedCssVars,
        backgroundColor: 'var(--wed-bg)',
        color: 'var(--wed-ink)',
      }}
      className="min-h-[100dvh] w-full"
    >
      <InviteCoverSkin {...props} />
    </div>
  );
}
