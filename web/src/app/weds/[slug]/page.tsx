import React from 'react';
import { notFound } from 'next/navigation';
import {
  fetchPublicInviteServer,
  fetchWeddingSessionServer,
  getWeddingRequestHost,
} from '@/weds/lib/serverSession';
import { PublicInviteExperience } from '@/components/weds/guest/PublicInviteExperience';

export default async function WeddingPublicCoverPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ preview?: string; view?: string; replay?: string; theme?: string }>;
}) {
  const { slug } = await params;
  const resolvedSearch = searchParams ? await searchParams : undefined;
  const previewToken = typeof resolvedSearch?.preview === 'string' ? resolvedSearch.preview.trim() : null;
  const themeOverride = typeof resolvedSearch?.theme === 'string' ? resolvedSearch.theme.trim() : null;
  const replaySeal = resolvedSearch?.replay === '1' || resolvedSearch?.view === 'invite';
  const [cover, session, host] = await Promise.all([
    fetchPublicInviteServer(slug, previewToken),
    fetchWeddingSessionServer(slug, previewToken),
    getWeddingRequestHost(),
  ]);

  if (!cover) {
    notFound();
  }

  const authenticatedDefaultSubpath = session?.authenticated
    ? session.role === 'PLANNER'
      ? 'home'
      : session.role === 'HOST'
      ? 'host'
      : session.role === 'CREW'
      ? 'crew'
      : session.role === 'MOMENTS_VIEWER'
      ? 'moments'
      : 'home'
    : null;

  return (
    <PublicInviteExperience
      cover={cover}
      host={host}
      authenticatedDefaultSubpath={authenticatedDefaultSubpath}
      isPlannerPreview={Boolean(session?.authenticated && session?.role === 'PLANNER')}
      initialReplaySeal={replaySeal}
      themeOverride={themeOverride}
    />
  );
}
