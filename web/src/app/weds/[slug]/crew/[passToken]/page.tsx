import React from 'react';
import { CrewOfflineDeskView } from '@/components/weds/crew/CrewOfflineDeskView';

export const dynamic = 'force-dynamic';

/**
 * 72-Hour Offline Ground Crew PWA (`weds.tharo.tech/<slug>/crew/<passToken>`).
 */
export default async function WeddingCrewPassPage({
  params,
}: {
  params: Promise<{ slug: string; passToken: string }>;
}) {
  const { slug, passToken } = await params;
  return (
    <div className="weds-viewport-shell weds-theme-root">
      <CrewOfflineDeskView slug={slug} passToken={passToken} />
    </div>
  );
}
