import React from 'react';
import { notFound, redirect } from 'next/navigation';
import {
  fetchPublicInviteServer,
  fetchWeddingSessionServer,
  getWeddingRequestHost,
} from '@/weds/lib/serverSession';
import { buildWeddingHref } from '@/weds/lib/routing';
import { GuestMomentsView } from '@/components/weds/guest/GuestMomentsView';

export default async function GuestMomentsPage({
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

  if (!cover) notFound();
  if (!session?.authenticated) {
    redirect(`${buildWeddingHref(host, slug, '')}#enter-celebration`);
  }

  return (
    <GuestMomentsView
      slug={slug}
      host={host}
      weddingId={cover.weddingId}
      coupleLabel={`${cover.coupleNames.partner1} & ${cover.coupleNames.partner2}`}
    />
  );
}
