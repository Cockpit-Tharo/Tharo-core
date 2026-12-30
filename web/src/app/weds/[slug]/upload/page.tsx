import { redirect } from 'next/navigation';
import { getWeddingRequestHost } from '@/weds/lib/serverSession';
import { buildWeddingHref } from '@/weds/lib/routing';

export const dynamic = 'force-dynamic';

/**
 * Retired Table QR upload route — cleanly redirects to the wedding invitation / guest home with zero 500s.
 */
export default async function RetiredTableQrUploadPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const host = await getWeddingRequestHost();
  redirect(buildWeddingHref(host, slug, 'home'));
}
