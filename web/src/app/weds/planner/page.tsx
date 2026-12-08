import React from 'react';
import { getWeddingRequestHost } from '@/weds/lib/serverSession';
import { StandaloneTahoePlannerShell } from '@/components/weds/planner/StandaloneTahoePlannerShell';

export const dynamic = 'force-dynamic';

export default async function WeddingPlannerHubPage() {
  const host = await getWeddingRequestHost();
  return <StandaloneTahoePlannerShell host={host} initialSubTab="weddings" />;
}
