import React from 'react';
import { redirect } from 'next/navigation';
import { fetchWeddingSessionServer, getWeddingRequestHost } from '@/weds/lib/serverSession';
import { buildWeddingHref, getPlannerBasePath } from '@/weds/lib/routing';
import { StandaloneTahoePlannerShell } from '@/components/weds/planner/StandaloneTahoePlannerShell';

export const dynamic = 'force-dynamic';

/**
 * World A — Planner Live Command Center (`weds.tharo.tech/<slug>/planner-live`).
 * Strict Server-Side RBAC Guard: only authenticated `PLANNER` role may access.
 */
export default async function WeddingPlannerLivePage({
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
    redirect(getPlannerBasePath(host));
  }

  if (session.role !== 'PLANNER') {
    if (session.role === 'HOST') {
      redirect(buildWeddingHref(host, slug, 'host'));
    }
    redirect(buildWeddingHref(host, slug, 'timetable'));
  }

  return <StandaloneTahoePlannerShell host={host} initialSlug={slug} initialSubTab="dashboard" />;
}
