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
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [cover, session, host] = await Promise.all([
    fetchPublicInviteServer(slug),
    fetchWeddingSessionServer(slug),
    getWeddingRequestHost(),
  ]);

  if (!cover) {
    notFound();
  }

  const authenticatedDefaultSubpath = session?.authenticated
    ? session.role === 'PLANNER'
      ? 'timetable'
      : session.role === 'HOST'
      ? 'host'
      : session.role === 'CREW'
      ? 'crew'
      : session.role === 'MOMENTS_VIEWER'
      ? 'moments'
      : 'timetable'
    : null;

  return (
    <PublicInviteExperience
      cover={cover}
      host={host}
      authenticatedDefaultSubpath={authenticatedDefaultSubpath}
      isPlannerPreview={Boolean(session?.authenticated && session?.role === 'PLANNER')}
    />
  );
}
