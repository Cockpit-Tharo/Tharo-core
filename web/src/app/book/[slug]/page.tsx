import PublicBookingPage from '@/components/dental/public/PublicBookingPage';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function BookSlugPage({ params }: PageProps) {
  const resolvedParams = await params;
  const slug = resolvedParams?.slug || 'calicut-dental';

  return <PublicBookingPage clinicSlug={slug} />;
}

