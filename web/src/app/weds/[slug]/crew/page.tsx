import { redirect } from 'next/navigation';
import { getWeddingRequestHost } from '@/weds/lib/serverSession';
import { buildWeddingHref } from '@/weds/lib/routing';

export const dynamic = 'force-dynamic';

/**
 * Retired Crew entry route — cleanly redirects to Guest Home with zero 500s.
 */
export default async function RetiredWeddingCrewPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const host = await getWeddingRequestHost();
  redirect(buildWeddingHref(host, slug, 'home'));
}
