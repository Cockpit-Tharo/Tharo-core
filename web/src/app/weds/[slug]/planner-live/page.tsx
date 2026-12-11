import { redirect } from 'next/navigation';
import { getWeddingRequestHost } from '@/weds/lib/serverSession';
import { buildWeddingPlannerHref } from '@/weds/lib/routing';

export const dynamic = 'force-dynamic';

export default async function WeddingSlugPlannerLiveRedirectPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [{ slug }, host] = await Promise.all([params, getWeddingRequestHost()]);
  redirect(buildWeddingPlannerHref(host, slug));
}
