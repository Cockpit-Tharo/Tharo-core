import React from 'react';
import Link from 'next/link';
import { headers } from 'next/headers';
import { getPlannerBasePath } from '@/weds/lib/routing';
import { WeddingThemeProvider } from '@/components/weds/WeddingThemeProvider';
import { WeddingLocaleProvider } from '@/components/weds/WeddingLocaleProvider';
import { LocalePillSwitcher } from '@/components/weds/LocalePillSwitcher';

export default async function WeddingHomePage() {
  const hdrs = await headers();
  const host = hdrs.get('x-wedding-host') || hdrs.get('host');
  const plannerHref = getPlannerBasePath(host);

  return (
    <WeddingThemeProvider presetKey="royal_rajasthani">
      <WeddingLocaleProvider defaultLocale="en" enabledLocales={['en', 'hi']}>
        <div className="weds-viewport-shell">
          <main className="min-h-[100dvh] flex flex-col items-center justify-center px-4 py-10 sm:px-6">
          <div className="w-full max-w-lg weds-ornamental-card rounded-3xl p-6 sm:p-10 text-center space-y-6">
            <div className="flex justify-center">
              <LocalePillSwitcher />
            </div>

            <div className="space-y-2">
              <p className="text-xs uppercase tracking-[0.22em] font-semibold text-[color:var(--wed-accent)]">
                Tharo Celebrations
              </p>
              <h1 className="weds-editorial-heading text-3xl sm:text-4xl font-semibold leading-tight">
                Living Wedding Portals
              </h1>
              <p className="text-sm sm:text-base text-[color:var(--wed-muted-ink)] leading-relaxed">
                Open your personal WhatsApp invitation link to view ceremony timings, travel
                details, and family hospitality—or sign in below as a Wedding Planner.
              </p>
            </div>

            <div className="weds-ornamental-divider" />

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
              <Link
                href={plannerHref}
                className="w-full sm:w-auto inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold transition-opacity hover:opacity-90"
              >
                Wedding Planner Console
              </Link>
            </div>
          </div>
        </main>
        </div>
      </WeddingLocaleProvider>
    </WeddingThemeProvider>
  );
}
