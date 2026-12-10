import PublicBookingPage from '@/components/dental/public/PublicBookingPage';
import SalonPublicBookingPage from '@/components/salon/public/SalonPublicBookingPage';

interface PageProps {
  params: Promise<{ slug: string }>;
}

const BACKEND_ORIGIN = (
  process.env.KERNEL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://127.0.0.1:5000'
).replace(/\/+$/, '');

export default async function BookSlugPage({ params }: PageProps) {
  const resolvedParams = await params;
  const slug = resolvedParams?.slug || 'calicut-dental';

  let vertical = slug.toLowerCase().includes('salon') ? 'salon' : 'dental';
  try {
    const res = await fetch(
      `${BACKEND_ORIGIN}/api/salon/public/resolve-vertical?slug=${encodeURIComponent(slug)}`,
      { cache: 'no-store', signal: AbortSignal.timeout(8000) }
    );
    if (res.ok) {
      const data = (await res.json()) as { vertical?: string };
      if (data?.vertical === 'salon' || data?.vertical === 'dental') {
        vertical = data.vertical;
      }
    }
  } catch {
    // Preserve slug-based fallback if backend is temporarily unreachable during SSR
  }

  if (vertical === 'salon') {
    return <SalonPublicBookingPage salonSlug={slug} />;
  }

  return <PublicBookingPage clinicSlug={slug} />;
}

