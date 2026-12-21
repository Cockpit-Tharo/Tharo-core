import React from 'react';
import { CrewOfflineDeskView } from '@/components/weds/crew/CrewOfflineDeskView';

export const dynamic = 'force-dynamic';

/**
 * Direct 72-Hour Offline Ground Crew PWA (`weds.tharo.tech/crew/<passToken>` & `/weds/crew/<passToken>`).
 */
export default async function DirectWeddingCrewPassPage({
  params,
}: {
  params: Promise<{ passToken: string }>;
}) {
  const { passToken } = await params;
  return (
    <div className="weds-viewport-shell weds-theme-root">
      <CrewOfflineDeskView slug="crew" passToken={passToken} />
    </div>
  );
}
