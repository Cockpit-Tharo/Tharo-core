import { PublicMicroListingView } from '@/components/real_estate/public/PublicMicroListingView';

interface PageProps {
  params: Promise<{ slug?: string[] }>;
}

export default async function PublicMicroListingDynamicPage({ params }: PageProps) {
  const resolvedParams = await params;
  const slugParts = Array.isArray(resolvedParams?.slug) ? resolvedParams.slug : [];
  const isPropertyRoute = slugParts[0] === 'property' && slugParts.length >= 2;
  const unitIdOrSlug = slugParts[slugParts.length - 1] || '';

  return (
    <PublicMicroListingView
      unitIdOrSlug={unitIdOrSlug}
      targetType={isPropertyRoute ? 'property' : 'unit'}
    />
  );
}
