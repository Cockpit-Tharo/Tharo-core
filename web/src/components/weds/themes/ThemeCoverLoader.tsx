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
  const designerCardSrc =
    props.cover.backdropWebpUrl ||
    props.cover.customCoverBannerUrl ||
    (props.cover.coverMedia?.mediaType === 'image' ? props.cover.coverMedia.url : '') ||
    '';
  const isFullCustomDesigner =
    props.cover.inviteCardMode === 'full_custom_designer' && Boolean(designerCardSrc);

  const fullCustomCrest = (
    props.cover.sacredCrest !== undefined ? props.cover.sacredCrest : props.resolvedBlessing || ''
  ).trim();

  if (isFullCustomDesigner) {
    return (
      <div
        style={{
          ...mergedCssVars,
          backgroundColor: 'var(--wed-bg)',
          color: 'var(--wed-ink)',
        }}
        className="min-h-[100dvh] w-full py-5 sm:py-8 px-4"
      >
        <div className="mx-auto w-full max-w-2xl space-y-5">
          {props.topBarSlot}

          <article className="relative overflow-hidden rounded-[28px] border border-[color:var(--wed-accent)]/45 bg-[color:var(--wed-surface)] shadow-xl">
            <div className="relative w-full bg-[color:var(--wed-bg)]">
              <img
                src={designerCardSrc}
                alt={`${props.cover.coupleNames.partner1} & ${props.cover.coupleNames.partner2} — Wedding Invitation`}
                className="w-full h-auto max-h-[78dvh] object-contain mx-auto block"
              />
            </div>

            <div className="px-5 py-6 sm:px-8 sm:py-7 text-center space-y-3 border-t border-[color:var(--wed-accent)]/25">
              {fullCustomCrest && (
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[color:var(--wed-primary)]">
                  {fullCustomCrest}
                </p>
              )}
              <h1 className="weds-editorial-heading text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
                {props.cover.coupleNames.partner1}{' '}
                <span className="italic text-[color:var(--wed-accent)]">&amp;</span>{' '}
                {props.cover.coupleNames.partner2}
              </h1>
              <p className="text-xs sm:text-sm font-medium text-[color:var(--wed-muted-ink)] weds-tabular">
                {props.cover.venueCity} · {props.dateRangeLabel}
                {props.daysToGo !== null && props.daysToGo > 0 ? ` · ${props.daysToGo} days to go` : ''}
              </p>
              {props.personalizedSlot}
            </div>
          </article>

          {props.footerActionSlot}
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        ...mergedCssVars,
        backgroundColor: 'var(--wed-bg)',
        color: 'var(--wed-ink)',
      }}
      className="relative min-h-[100dvh] w-full overflow-x-hidden"
    >
      {props.cover.backdropWebpUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-0 opacity-[0.14]"
          style={{
            backgroundImage: `url(${props.cover.backdropWebpUrl})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
      )}
      {props.cover.archFrameWebpUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-[1] opacity-[0.22]"
          style={{
            backgroundImage: `url(${props.cover.archFrameWebpUrl})`,
            backgroundSize: 'contain',
            backgroundPosition: 'top center',
            backgroundRepeat: 'no-repeat',
          }}
        />
      )}
      <div className="relative z-10">
        <InviteCoverSkin {...props} />
      </div>
    </div>
  );
}
