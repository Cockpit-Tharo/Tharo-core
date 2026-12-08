import { redirect } from 'next/navigation';
import { fetchWeddingSessionServer, getWeddingRequestHost } from '@/weds/lib/serverSession';
import { buildWeddingHref } from '@/weds/lib/routing';

/**
 * Server-Side RBAC Guard:
 * GUEST role is immediately blocked from `/<slug>/guestlist` and redirected to `/<slug>/timetable`.
 * HOST and PLANNER roles route cleanly to `/<slug>/host` (or Layer 3 full view).
 */
export default async function GuestlistRbacGuardPage({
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
  if (session.role === 'MOMENTS_VIEWER') {
    redirect(buildWeddingHref(host, slug, 'moments'));
  }
  if (session.role === 'GUEST' || session.role === 'CREW') {
    redirect(buildWeddingHref(host, slug, 'timetable'));
  }

  redirect(buildWeddingHref(host, slug, session.role === 'PLANNER' ? 'planner-live' : 'host'));
}
