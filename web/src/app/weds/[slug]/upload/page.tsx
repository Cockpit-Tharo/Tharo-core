import React from 'react';
import { TableQrUploadView } from '@/components/weds/guest/TableQrUploadView';

export const dynamic = 'force-dynamic';

export default async function WeddingTableQrUploadPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ t?: string; token?: string }>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const token = String(sp?.t || sp?.token || '').trim();
  return <TableQrUploadView slug={slug} token={token} />;
}
