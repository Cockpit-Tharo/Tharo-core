import React from 'react';
import { notFound, redirect } from 'next/navigation';
import {
  fetchPublicInviteServer,
  fetchWeddingSessionServer,
  getWeddingRequestHost,
} from '@/weds/lib/serverSession';
import { buildWeddingHref } from '@/weds/lib/routing';
import { GuestHomeView } from '@/components/weds/guest/GuestHomeView';

/**
 * Legacy `/my-stay` bookmark route — seamlessly renders Guest Home with the
 * `My Info & Pass` bottom sheet opened to the Stay/RSVP section so zero links break.
 */
export default async function GuestMyStayPage({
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
  if (session.role === 'MOMENTS_VIEWER') {
    redirect(buildWeddingHref(host, slug, 'moments'));
  }

  return (
    <GuestHomeView
      slug={slug}
      host={host}
      weddingId={cover.weddingId}
      coupleLabel={`${cover.coupleNames.partner1} & ${cover.coupleNames.partner2}`}
      initialOpenInfoSection="stay"
    />
  );
}
