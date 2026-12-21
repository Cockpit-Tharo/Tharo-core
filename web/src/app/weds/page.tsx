import React from 'react';
import { headers } from 'next/headers';
import { getPlannerBasePath } from '@/weds/lib/routing';
import { WeddingThemeProvider } from '@/components/weds/WeddingThemeProvider';
import { WeddingLocaleProvider } from '@/components/weds/WeddingLocaleProvider';
import { WeddingLandingCard } from '@/components/weds/guest/WeddingLandingCard';

export default async function WeddingHomePage() {
  const hdrs = await headers();
  const host = hdrs.get('x-wedding-host') || hdrs.get('host');
  const plannerHref = getPlannerBasePath(host);

  return (
    <WeddingThemeProvider presetKey="royal_rajasthani">
      <WeddingLocaleProvider defaultLocale="en" enabledLocales={['en', 'hi']}>
        <WeddingLandingCard plannerHref={plannerHref} />
      </WeddingLocaleProvider>
    </WeddingThemeProvider>
  );
}
