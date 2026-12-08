import React from 'react';
import { redirect } from 'next/navigation';
import { fetchWeddingSessionServer, getWeddingRequestHost } from '@/weds/lib/serverSession';
import { buildWeddingHref } from '@/weds/lib/routing';
import { HostCelebrationView } from '@/components/weds/host/HostCelebrationView';

export const dynamic = 'force-dynamic';

/**
 * World B — Calm Shaadi-Styled Host View (`weds.tharo.tech/<slug>/host`).
 * Strict Server-Side RBAC Guard: allows `HOST` and `PLANNER`; redirects `GUEST` -> `/<slug>/timetable`.
 */
export default async function WeddingHostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [host, session] = await Promise.all([
    getWeddingRequestHost(),
    fetchWeddingSessionServer(slug),
  ]);

  if (!session?.authenticated) {
    redirect(buildWeddingHref(host, slug));
  }

  if (session.role === 'MOMENTS_VIEWER') {
    redirect(buildWeddingHref(host, slug, 'moments'));
  }

  if (session.role !== 'HOST' && session.role !== 'PLANNER' && !session.hasPlannerAccess) {
    redirect(buildWeddingHref(host, slug, 'timetable'));
  }

  return (
    <HostCelebrationView
      slug={slug}
      host={host}
      isPlannerPreview={session.role === 'PLANNER' || Boolean(session.hasPlannerAccess)}
    />
  );
}
