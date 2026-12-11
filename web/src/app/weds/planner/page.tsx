import { redirect } from 'next/navigation';
import { getWeddingRequestHost } from '@/weds/lib/serverSession';
import { buildWeddingPlannerHref } from '@/weds/lib/routing';

export const dynamic = 'force-dynamic';

export default async function WeddingPlannerUnifiedRedirectPage() {
  const host = await getWeddingRequestHost();
  redirect(buildWeddingPlannerHref(host));
}
