import { NextRequest, NextResponse } from 'next/server';
import { fetchPublicInviteServer } from '@/weds/lib/serverSession';
import { getWeddingBasePath } from '@/weds/lib/routing';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const host = req.headers.get('x-wedding-host') || req.headers.get('host');
  const basePath = getWeddingBasePath(host, slug);
  const cover = await fetchPublicInviteServer(slug);

  const name = cover
    ? `${cover.coupleNames.partner1} & ${cover.coupleNames.partner2}`
    : 'Wedding Celebration';

  const manifest = {
    name: `${name} — Wedding Pass`,
    short_name: name.slice(0, 14),
    description: cover?.title || 'Living Wedding Portal & Offline Hospitality Pass',
    start_url: basePath ? `${basePath}/timetable` : '/timetable',
    scope: basePath ? `${basePath}/` : '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: cover?.baseThemeTokens?.background || '#FFFDF7',
    theme_color: cover?.baseThemeTokens?.primary || '#8B1E2B',
    icons: [
      {
        src: '/weds-icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any maskable',
      },
      {
        src: '/weds-icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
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
