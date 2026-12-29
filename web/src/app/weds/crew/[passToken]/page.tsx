import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

/**
 * Retired global Crew Pass route — redirects safely to `/weds`.
 */
export default function RetiredDirectCrewPassPage() {
  redirect('/weds');
}
