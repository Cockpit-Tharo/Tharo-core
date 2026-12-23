import React from 'react';
import { notFound } from 'next/navigation';
import {
  fetchPublicInviteServer,
  fetchTokenPortalServer,
  fetchWeddingSessionServer,
  getWeddingRequestHost,
} from '@/weds/lib/serverSession';
import { PublicInviteExperience } from '@/components/weds/guest/PublicInviteExperience';

export default async function WeddingTokenInvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; token: string }>;
  searchParams?: Promise<{ view?: string; replay?: string; theme?: string; m?: string }>;
}) {
  const { slug, token } = await params;
  const resolvedQuery = searchParams ? await searchParams : {};
  const isReplayInvite = resolvedQuery?.replay === '1' || resolvedQuery?.view === 'invite';
  const themeOverride = typeof resolvedQuery?.theme === 'string' ? resolvedQuery.theme.trim() : null;
  const memberIdParam = typeof resolvedQuery?.m === 'string' ? resolvedQuery.m.trim() : undefined;
  const [cover, tokenData, session, host] = await Promise.all([
    fetchPublicInviteServer(slug),
    fetchTokenPortalServer(slug, token, memberIdParam),
    fetchWeddingSessionServer(slug),
    getWeddingRequestHost(),
  ]);

  if (!cover || !tokenData) {
    notFound();
  }

  const isPostRsvpAutoGeneral = Boolean(
    tokenData.isPostRsvpAutoGeneral || !tokenData.household
  );
  const hhIdParam = tokenData.household?.id || tokenData.household?._id || '';
  const authenticatedDefaultSubpath =
    !isReplayInvite && !isPostRsvpAutoGeneral && (session?.authenticated || tokenData.isVerifiedSession)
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

  return (
    <PublicInviteExperience
      cover={cover}
      host={host}
      isPostRsvpAutoGeneral={isPostRsvpAutoGeneral}
      personalized={
        isPostRsvpAutoGeneral || !tokenData.household
          ? null
          : {
              accessToken: token,
              householdName: tokenData.household.householdName,
              salutation: tokenData.household.salutation,
              rsvpStatus: tokenData.household.rsvpStatus,
              inviteScope: tokenData.household.inviteScope,
              customGreetingSuffix: tokenData.household.customGreetingSuffix,
              invitedSeatCap: tokenData.household.invitedSeatCap ?? tokenData.household.maxMembersCap,
              momentsViewerCode: tokenData.household.momentsViewerCode || null,
              isVerifiedSession: Boolean(tokenData.isVerifiedSession),
              accessMode: tokenData.accessMode,
              pendingRsvpAllowed: Boolean(tokenData.pendingRsvpAllowed),
              isPostRsvpAutoGeneral: false,
              recipientMember: tokenData.recipientMember || null,
              pendingMembers: Array.isArray(tokenData.pendingMembers) ? tokenData.pendingMembers : undefined,
              hasPrivateCeremoniesCount: Number(tokenData.hasPrivateCeremoniesCount || 0),
              memberIdParam: memberIdParam || null,
              rsvpSubmittedByName: tokenData.household.rsvpSubmittedByName || undefined,
              householdVersion:
                typeof tokenData.household.__v === 'number'
                  ? tokenData.household.__v
                  : typeof tokenData.household.version === 'number'
                    ? tokenData.household.version
                    : undefined,
            }
      }
      authenticatedDefaultSubpath={authenticatedDefaultSubpath}
      themeOverride={themeOverride}
    />
  );
}
