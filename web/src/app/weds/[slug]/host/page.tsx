import React from 'react';
import { redirect } from 'next/navigation';
import { fetchWeddingSessionServer, getWeddingRequestHost } from '@/weds/lib/serverSession';
import { buildWeddingHref } from '@/weds/lib/routing';
import { HostCelebrationView } from '@/components/weds/host/HostCelebrationView';
import { HostMagicLinkRedeemer } from '@/components/weds/host/HostMagicLinkRedeemer';

export const dynamic = 'force-dynamic';

/**
 * World B — Calm Shaadi-Styled Host View (`weds.tharo.tech/<slug>/host`).
 * Strict Server-Side RBAC Guard: allows `HOST` and `PLANNER`; redirects `GUEST` -> `/<slug>/timetable`.
 */
export default async function WeddingHostPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ preview?: string; magic?: string; embed?: string; side?: string }>;
}) {
  const { slug } = await params;
  const resolvedSearch = searchParams ? await searchParams : undefined;
  const previewToken = typeof resolvedSearch?.preview === 'string' ? resolvedSearch.preview.trim() : null;
  const magicToken = typeof resolvedSearch?.magic === 'string' ? resolvedSearch.magic.trim() : null;
  const isEmbeddedPreview = resolvedSearch?.embed === '1';
  const rawSide = typeof resolvedSearch?.side === 'string' ? resolvedSearch.side.trim().toLowerCase() : '';
  const initialPreviewSide: 'both' | 'bride' | 'groom' =
    rawSide === 'bride' || rawSide === 'groom' ? rawSide : 'both';
  const [host, session] = await Promise.all([
    getWeddingRequestHost(),
    fetchWeddingSessionServer(slug, previewToken),
  ]);

  if (
    magicToken &&
    (!session?.authenticated || (session.role !== 'HOST' && session.role !== 'PLANNER' && !session.hasPlannerAccess))
  ) {
    return <HostMagicLinkRedeemer slug={slug} magicToken={magicToken} host={host} />;
  }

  if (!session?.authenticated) {
    redirect(buildWeddingHref(host, slug));
  }

  if (session.role !== 'HOST' && session.role !== 'PLANNER' && !session.hasPlannerAccess) {
    redirect(buildWeddingHref(host, slug, 'home'));
  }

  return (
    <HostCelebrationView
      slug={slug}
      host={host}
      isPlannerPreview={session.role === 'PLANNER' || Boolean(session.hasPlannerAccess)}
      isEmbeddedPreview={isEmbeddedPreview}
      initialPreviewSide={initialPreviewSide}
    />
  );
}
