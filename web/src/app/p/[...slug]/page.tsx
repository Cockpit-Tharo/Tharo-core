import { PublicDirectoryView } from '@/components/real_estate/public/PublicDirectoryView';
import { PublicMicroListingView } from '@/components/real_estate/public/PublicMicroListingView';

interface PageProps {
  params: Promise<{ slug?: string[] }>;
  searchParams: Promise<{ dir?: string; sub?: string }>;
}

export default async function PublicMicroListingDynamicPage({ params, searchParams }: PageProps) {
  const resolvedParams = await params;
  const resolvedSearch = await searchParams;
  const slugParts = Array.isArray(resolvedParams?.slug) ? resolvedParams.slug : [];
  const dirSlug = typeof resolvedSearch?.dir === 'string' ? resolvedSearch.dir : undefined;
  const subSlug = typeof resolvedSearch?.sub === 'string' ? resolvedSearch.sub : undefined;

  if (slugParts[0] === 'folder' && slugParts[1]) {
    return <PublicDirectoryView slugOrToken={slugParts[1]} initialSubId={subSlug} />;
  }

  if (slugParts.length === 1 && slugParts[0]) {
    return <PublicDirectoryView slugOrToken={slugParts[0]} initialSubId={subSlug} />;
  }

  const isPropertyRoute = slugParts[0] === 'property' && slugParts.length >= 2;
  const projectSlug = !isPropertyRoute && slugParts.length >= 2 ? slugParts[0] : undefined;
  const unitIdOrSlug = slugParts[slugParts.length - 1] || '';

  return (
    <PublicMicroListingView
      unitIdOrSlug={unitIdOrSlug}
      projectSlug={projectSlug}
      targetType={isPropertyRoute ? 'property' : 'unit'}
      dirSlug={dirSlug}
      subSlug={subSlug}
    />
  );
}
