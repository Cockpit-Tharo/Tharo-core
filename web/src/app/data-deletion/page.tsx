import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

const HUB_BASE_URL = (process.env.NEXT_PUBLIC_HUB_URL || 'https://tharo.tech').replace(/\/+$/, '');

export default async function DataDeletionRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const params = await searchParams;
  const code = typeof params?.code === 'string' ? params.code.trim() : '';
  const target = code
    ? `${HUB_BASE_URL}/data-deletion?code=${encodeURIComponent(code)}`
    : `${HUB_BASE_URL}/data-deletion`;
  redirect(target);
}
