import PublicBookingPage from '@/components/dental/public/PublicBookingPage';
import SalonPublicBookingPage from '@/components/salon/public/SalonPublicBookingPage';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function BookSlugPage({ params }: PageProps) {
  const resolvedParams = await params;
  const slug = resolvedParams?.slug || 'calicut-dental';

  if (slug.toLowerCase().includes('salon')) {
    return <SalonPublicBookingPage salonSlug={slug} />;
  }

  return <PublicBookingPage clinicSlug={slug} />;
}

