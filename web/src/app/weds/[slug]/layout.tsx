import type { Metadata } from 'next';
import React from 'react';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import { fetchPublicInviteServer, getWeddingRequestHost } from '@/weds/lib/serverSession';
import { buildWeddingHref } from '@/weds/lib/routing';
import { WeddingThemeProvider } from '@/components/weds/WeddingThemeProvider';
import { mergeDesignerTokens } from '@/components/weds/themes/sharedPrimitives';
import { WeddingLocaleProvider } from '@/components/weds/WeddingLocaleProvider';
import { extractScriptFromLocale } from '@/weds/lib/fontLoader';
import { loadUiDictionary } from '@/weds/locales/registry';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const [cover, host] = await Promise.all([fetchPublicInviteServer(slug), getWeddingRequestHost()]);
  const manifestHref = buildWeddingHref(host, slug, 'manifest.webmanifest');

  if (!cover) {
    return {
      title: 'Wedding Not Found',
      robots: { index: false, follow: false },
    };
  }

  return {
    title: `${cover.coupleNames.partner1} & ${cover.coupleNames.partner2} — Wedding Invitation`,
    description: `${cover.title} · ${cover.venueCity}`,
    manifest: manifestHref,
    robots: { index: false, follow: false, nocache: true },
    appleWebApp: {
      capable: true,
      statusBarStyle: 'default',
      title: `${cover.coupleNames.partner1} & ${cover.coupleNames.partner2}`,
    },
  };
}

export default async function WeddingSlugLayout({
  params,
  children,
}: {
  params: Promise<{ slug: string }>;
  children: React.ReactNode;
}) {
  const { slug } = await params;
  const cover = await fetchPublicInviteServer(slug);
  if (!cover) {
    notFound();
  }

  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get('wed_locale')?.value;
  const resolvedLocale =
    cookieLocale && cover.enabledLocales.includes(cookieLocale)
      ? cookieLocale
      : cover.defaultLocale || 'en';
  const initialDict = await loadUiDictionary(extractScriptFromLocale(resolvedLocale));

  const initialMergedTokens = mergeDesignerTokens(
    cover.baseThemeTokens,
    cover.customPaletteOverrides
  );

  return (
    <WeddingThemeProvider
      initialTokens={initialMergedTokens}
      presetKey={cover.themePresetKey}
    >
      <WeddingLocaleProvider
        defaultLocale={resolvedLocale}
        enabledLocales={cover.enabledLocales}
        initialDictionary={initialDict}
      >
        <div className="weds-viewport-shell">{children}</div>
      </WeddingLocaleProvider>
    </WeddingThemeProvider>
  );
}
