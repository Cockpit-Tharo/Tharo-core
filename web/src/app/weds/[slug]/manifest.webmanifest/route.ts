import { NextRequest, NextResponse } from 'next/server';
import { fetchPublicInviteServer } from '@/weds/lib/serverSession';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const cover = await fetchPublicInviteServer(slug);

  const name = cover
    ? `${cover.coupleNames.partner1} & ${cover.coupleNames.partner2}`
    : 'Wedding Celebration';

  const manifest = {
    name: `${name} — Wedding Pass`,
    short_name: name.slice(0, 14),
    description: cover?.title || 'Living Wedding Portal & Offline Hospitality Pass',
    start_url: `/${slug}/timetable`,
    scope: `/${slug}/`,
    display: 'standalone',
    orientation: 'portrait',
    background_color: cover?.baseThemeTokens?.background || '#FFFDF7',
    theme_color: cover?.baseThemeTokens?.primary || '#8B1E2B',
    icons: [
      {
        src: '/favicon.ico',
        sizes: '48x48',
        type: 'image/x-icon',
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
}
