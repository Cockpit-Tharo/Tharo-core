import { redirect } from 'next/navigation';
import { fetchWeddingSessionServer, getWeddingRequestHost } from '@/weds/lib/serverSession';
import { buildWeddingHref } from '@/weds/lib/routing';

/**
 * Server-Side RBAC Guard:
 * GUEST role is immediately blocked from `/<slug>/logistics` and redirected to `/<slug>/timetable`.
 */
export default async function LogisticsRbacGuardPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [session, host] = await Promise.all([
    fetchWeddingSessionServer(slug),
    getWeddingRequestHost(),
  ]);

  if (!session?.authenticated) {
    redirect(`${buildWeddingHref(host, slug, '')}#enter-celebration`);
  }
  if (session.role === 'GUEST' || session.role === 'CREW' || session.role === 'MOMENTS_VIEWER') {
    redirect(buildWeddingHref(host, slug, 'home'));
  }

  redirect(buildWeddingHref(host, slug, session.role === 'PLANNER' ? 'planner-live' : 'host'));
}
