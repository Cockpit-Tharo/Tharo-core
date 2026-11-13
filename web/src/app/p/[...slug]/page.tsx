import { PublicMicroListingView } from '@/components/real_estate/public/PublicMicroListingView';

interface PageProps {
  params: Promise<{ slug: string[] }>;
}

export default async function PublicMicroListingDynamicPage({ params }: PageProps) {
  const resolvedParams = await params;
  const slugParts = resolvedParams?.slug || [];

  // Supports both /p/:unitId and /p/:projectSlug/:unitId
  const unitIdOrSlug = slugParts.length >= 2 ? slugParts[1] : (slugParts[0] || 'A-1001');

  return <PublicMicroListingView unitIdOrSlug={unitIdOrSlug} />;
}

