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
}: {
  params: Promise<{ slug: string; token: string }>;
}) {
  const { slug, token } = await params;
  const [cover, tokenData, session, host] = await Promise.all([
    fetchPublicInviteServer(slug),
    fetchTokenPortalServer(slug, token),
    fetchWeddingSessionServer(slug),
    getWeddingRequestHost(),
  ]);

  if (!cover || !tokenData?.household) {
    notFound();
  }

  const hhIdParam = tokenData.household?.id || tokenData.household?._id || '';
  const authenticatedDefaultSubpath =
    session?.authenticated || tokenData.isVerifiedSession
      ? session?.role === 'PLANNER'
        ? hhIdParam
          ? `timetable?householdId=${encodeURIComponent(String(hhIdParam))}`
          : 'timetable'
        : session?.role === 'HOST'
        ? 'host'
        : session?.role === 'MOMENTS_VIEWER'
        ? 'moments'
        : 'timetable'
      : null;

  return (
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
  );
}
