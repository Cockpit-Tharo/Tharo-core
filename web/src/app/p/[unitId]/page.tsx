import { PublicMicroListingView } from '@/components/real_estate/public/PublicMicroListingView';

interface PageProps {
  params: Promise<{ unitId: string }>;
}

export default async function UnitMicroListingPage({ params }: PageProps) {
  const resolvedParams = await params;
  const unitIdOrSlug = resolvedParams?.unitId || 'A-1001';

  return <PublicMicroListingView unitIdOrSlug={unitIdOrSlug} />;
}

