import { NextRequest, NextResponse } from 'next/server';

const KERNEL_API_URL = (
  process.env.KERNEL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === 'production' ? 'https://api.tharo.tech' : 'http://localhost:5000')
).replace(/\/+$/, '');

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/**
 * Live RFC 5545 `.ics` subscription route (`/weds/<slug>/calendar.ics` and `weds.tharo.tech/<slug>/calendar.ics`).
 * Proxies cookies & optional `?token=` / `?householdId=` query parameters to kernel-os Gate-1 calendar generator.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const targetUrl = new URL(`${KERNEL_API_URL}/api/wedding/${encodeURIComponent(slug)}/calendar.ics`);
  const token = request.nextUrl.searchParams.get('token');
  const householdId = request.nextUrl.searchParams.get('householdId');
  const attendingOnly = request.nextUrl.searchParams.get('attendingOnly');
  if (token) targetUrl.searchParams.set('token', token);
  if (householdId) targetUrl.searchParams.set('householdId', householdId);
  if (attendingOnly) targetUrl.searchParams.set('attendingOnly', attendingOnly);

  const cookieHeader = request.headers.get('cookie') || '';
  const upstream = await fetch(targetUrl.toString(), {
    method: 'GET',
    headers: cookieHeader ? { Cookie: cookieHeader } : {},
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });

  const body = await upstream.text();
  if (!upstream.ok) {
    return new NextResponse(body || 'Calendar feed unavailable.', {
      status: upstream.status,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  return new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `inline; filename="${slug}-schedule.ics"`,
      'Cache-Control': 'no-cache, max-age=0',
    },
  });
}
