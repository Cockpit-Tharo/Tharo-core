import type { Metadata } from 'next';
import React from 'react';
import { notFound } from 'next/navigation';
import {
  fetchPublicInviteServer,
  fetchWeddingSessionServer,
  getWeddingRequestHost,
} from '@/weds/lib/serverSession';
import { PublicInviteExperience } from '@/components/weds/guest/PublicInviteExperience';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const cover = await fetchPublicInviteServer(slug);
  if (!cover) {
    return {
      title: 'Wedding Invitation',
      referrer: 'no-referrer',
      robots: { index: false, follow: false, nocache: true },
    };
  }
  const coupleTitle = `${cover.coupleNames.partner1} & ${cover.coupleNames.partner2}`;
  return {
    title: `${coupleTitle} — Wedding Invitation`,
    description: `${cover.title} · ${cover.venueCity}`,
    referrer: 'no-referrer',
    robots: { index: false, follow: false, nocache: true },
    openGraph: {
      title: `${coupleTitle} — Wedding Celebration`,
      description: `Celebrating in ${cover.venueCity}`,
      type: 'website',
    },
    twitter: {
      card: 'summary',
      title: `${coupleTitle} — Wedding Celebration`,
      description: `Celebrating in ${cover.venueCity}`,
    },
  };
}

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
      : 'home'
    : null;

  return (
    <PublicInviteExperience
      cover={cover}
      host={host}
      lifecycleStatus={(cover as any).lifecycleStatus || 'active'}
      officialAlbumUrl={(cover as any).officialAlbumUrl || null}
      officialAlbumLabel={(cover as any).officialAlbumLabel || null}
      authenticatedDefaultSubpath={authenticatedDefaultSubpath}
      isPlannerPreview={Boolean(session?.authenticated && session?.role === 'PLANNER')}
      initialReplaySeal={replaySeal}
      themeOverride={themeOverride}
    />
  );
}
