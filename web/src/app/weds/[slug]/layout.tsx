import type { Metadata } from 'next';
import React from 'react';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import { Cinzel, Cormorant_Garamond, Great_Vibes, Plus_Jakarta_Sans } from 'next/font/google';
import { fetchPublicInviteServer, getWeddingRequestHost } from '@/weds/lib/serverSession';

const rhCormorant = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-rh-cormorant',
  display: 'swap',
});

const rhCinzel = Cinzel({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-rh-cinzel',
  display: 'swap',
});

const rhJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-rh-jakarta',
  display: 'swap',
});

const rhScript = Great_Vibes({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-rh-script',
  display: 'swap',
});
import { buildWeddingHref } from '@/weds/lib/routing';
import { WeddingThemeProvider } from '@/components/weds/WeddingThemeProvider';
import { mergeDesignerTokens } from '@/weds/lib/themeEngine';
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

  const coupleTitle = `${cover.coupleNames.partner1} & ${cover.coupleNames.partner2}`;
  return {
    title: `${coupleTitle} — Wedding Invitation`,
    description: `${cover.title} · ${cover.venueCity}`,
    manifest: manifestHref,
    referrer: 'no-referrer',
    robots: { index: false, follow: false, nocache: true },
    openGraph: {
      title: `${coupleTitle} — Wedding Celebration`,
      description: `Warmly celebrating in ${cover.venueCity}`,
      type: 'website',
    },
    twitter: {
      card: 'summary',
      title: `${coupleTitle} — Wedding Celebration`,
      description: `Warmly celebrating in ${cover.venueCity}`,
    },
    appleWebApp: {
      capable: true,
      statusBarStyle: 'default',
      title: coupleTitle,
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
        <div
          className={`weds-viewport-shell ${rhCormorant.variable} ${rhCinzel.variable} ${rhJakarta.variable} ${rhScript.variable}`}
        >
          {children}
        </div>
      </WeddingLocaleProvider>
    </WeddingThemeProvider>
  );
}
