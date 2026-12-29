import { redirect } from 'next/navigation';
import { getWeddingRequestHost } from '@/weds/lib/serverSession';
import { buildWeddingHref } from '@/weds/lib/routing';

export const dynamic = 'force-dynamic';

/**
 * Retired Crew Pass route — cleanly redirects to Guest Home with zero 500s.
 */
export default async function RetiredWeddingCrewPassPage({
  params,
}: {
  params: Promise<{ slug: string; passToken: string }>;
}) {
  const { slug } = await params;
  const host = await getWeddingRequestHost();
  redirect(buildWeddingHref(host, slug, 'home'));
}
