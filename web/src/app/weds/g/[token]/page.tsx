import React from 'react';
import { notFound } from 'next/navigation';
import { cookies } from 'next/headers';
import {
  fetchPublicInviteServer,
  fetchTokenPortalServer,
  fetchWeddingSessionServer,
  getWeddingRequestHost,
  resolveTokenSlugServer,
} from '@/weds/lib/serverSession';
import { extractScriptFromLocale } from '@/weds/lib/fontLoader';
import { loadUiDictionary } from '@/weds/locales/registry';
import { WeddingThemeProvider } from '@/components/weds/WeddingThemeProvider';
import { mergeDesignerTokens } from '@/weds/lib/themeEngine';
import { WeddingLocaleProvider } from '@/components/weds/WeddingLocaleProvider';
import { PublicInviteExperience } from '@/components/weds/guest/PublicInviteExperience';

export const dynamic = 'force-dynamic';

/**
 * Direct Household Token Portal (`weds.tharo.tech/g/<token>` & `/weds/g/<token>`).
 */
export default async function DirectTokenInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const resolved = await resolveTokenSlugServer(token);
  if (!resolved?.slug) {
    notFound();
  }

  const slug = resolved.slug;
  const [cover, tokenData, session, host] = await Promise.all([
    fetchPublicInviteServer(slug),
    fetchTokenPortalServer(slug, token),
    fetchWeddingSessionServer(slug),
    getWeddingRequestHost(),
  ]);

  if (!cover || !tokenData?.household) {
    notFound();
  }

  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get('wed_locale')?.value;
  const resolvedLocale =
    cookieLocale && cover.enabledLocales.includes(cookieLocale)
      ? cookieLocale
      : cover.defaultLocale || 'en';
  const initialDict = await loadUiDictionary(extractScriptFromLocale(resolvedLocale));

  const hhIdParam = tokenData.household?.id || tokenData.household?._id || '';
  const authenticatedDefaultSubpath =
    session?.authenticated || tokenData.isVerifiedSession
      ? session?.role === 'PLANNER'
        ? hhIdParam
          ? `home?householdId=${encodeURIComponent(String(hhIdParam))}`
          : 'home'
        : session?.role === 'HOST'
        ? 'host'
        : session?.role === 'MOMENTS_VIEWER'
        ? 'moments'
        : 'home'
      : null;

  const initialMergedTokens = mergeDesignerTokens(
    cover.baseThemeTokens,
    cover.customPaletteOverrides
  );

  return (
    <WeddingThemeProvider initialTokens={initialMergedTokens} presetKey={cover.themePresetKey}>
      <WeddingLocaleProvider
        defaultLocale={resolvedLocale}
        enabledLocales={cover.enabledLocales}
        initialDictionary={initialDict}
      >
        <div className="weds-viewport-shell">
          <PublicInviteExperience
            cover={cover}
            host={host}
            personalized={{
              accessToken: token,
              householdName: tokenData.household.householdName,
              salutation: tokenData.household.salutation,
              rsvpStatus: tokenData.household.rsvpStatus,
              inviteScope: tokenData.household.inviteScope,
              customGreetingSuffix: tokenData.household.customGreetingSuffix,
              invitedSeatCap: tokenData.household.invitedSeatCap ?? tokenData.household.maxMembersCap,
              momentsViewerCode: tokenData.household.momentsViewerCode || null,
              isVerifiedSession: Boolean(tokenData.isVerifiedSession),
            }}
            authenticatedDefaultSubpath={authenticatedDefaultSubpath}
          />
        </div>
      </WeddingLocaleProvider>
    </WeddingThemeProvider>
  );
}
