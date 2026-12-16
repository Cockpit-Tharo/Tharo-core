import { NextRequest, NextResponse } from 'next/server';
import { resolveVerticalFromHostname } from './lib/verticalHostConfig';

const WEDDING_HOSTS = new Set([
  'weds.tharo.tech',
  'weds.localhost',
  'weds.127.0.0.1',
]);

const HQ_HOSTS = new Set([
  'hq.tharo.tech',
  'hq.localhost',
  'hq.127.0.0.1',
]);

const BOT_SCANNER_PATTERN =
  /\.(php|env|xml|sql|bak|ini|cgi|asp|aspx|jsp)$|\/(wp-admin|wp-login|wp-content|xmlrpc|phpmyadmin|\.git|\.env)/i;

const STATIC_ASSET_EXT_RE =
  /\.(?:js|mjs|cjs|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|txt|xml|json)$/i;

const BYPASS_PREFIXES = ['/_next', '/api', '/favicon.ico', '/robots.txt', '/sw.js', '/manifest.json'];

function normalizeHost(rawHost: string | null): string {
  if (!rawHost) return '';
  return rawHost.toLowerCase().split(':')[0].trim();
}

function attachNoIndexHeaders(res: NextResponse): NextResponse {
  res.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  return res;
}

/**
 * Next.js 16 Proxy (`web/src/proxy.ts`):
 * - Strictly scoped to `weds.tharo.tech`, `weds.localhost`, and direct `/weds/*` local paths.
 * - Zero impact on existing verticals (`salon.tharo.tech`, `clinic.tharo.tech`, `realty.tharo.tech`, `app.tharo.tech`, `localhost:3000/`).
 * - Blocks bot/scanner extensions immediately with 404 before touching MongoDB.
 * - Attaches `X-Robots-Tag: noindex, nofollow, noarchive` on all Wedding OS responses.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hostname = normalizeHost(request.headers.get('x-forwarded-host') || request.headers.get('host'));
  const isWeddingHost = WEDDING_HOSTS.has(hostname);
  const isDirectWedsPath = pathname === '/weds' || pathname.startsWith('/weds/');
  const isHqHost = HQ_HOSTS.has(hostname);
  const isDirectHqPath = pathname === '/hq' || pathname.startsWith('/hq/');

  // Isolated Owner Control Plane (hq.tharo.tech) host routing + noindex + scanner protection
  if (isHqHost || isDirectHqPath) {
    if (BOT_SCANNER_PATTERN.test(pathname)) {
      return attachNoIndexHeaders(new NextResponse('Not Found', { status: 404 }));
    }
    if (BYPASS_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
      return NextResponse.next();
    }
    const hqHeaders = new Headers(request.headers);
    hqHeaders.set('x-hq-host', hostname || 'localhost');
    if (isHqHost && !isDirectHqPath) {
      const rewrittenUrl = request.nextUrl.clone();
      rewrittenUrl.pathname = pathname === '/' ? '/hq' : `/hq${pathname}`;
      rewrittenUrl.search = search;
      return attachNoIndexHeaders(
        NextResponse.rewrite(rewrittenUrl, {
          request: { headers: hqHeaders },
        })
      );
    }
    return attachNoIndexHeaders(
      NextResponse.next({
        request: { headers: hqHeaders },
      })
    );
  }

  if (!isWeddingHost && !isDirectWedsPath) {
    const resolvedVertical = resolveVerticalFromHostname(hostname);
    if (!resolvedVertical) {
      return NextResponse.next();
    }
    const headers = new Headers(request.headers);
    headers.set('x-vertical-host', hostname || 'app.tharo.tech');
    headers.set('x-resolved-vertical', resolvedVertical);
    if (
      resolvedVertical === 'salon' &&
      pathname.startsWith('/pay/') &&
      !pathname.startsWith('/pay/salon/') &&
      !BYPASS_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
    ) {
      const rewrittenUrl = request.nextUrl.clone();
      rewrittenUrl.pathname = `/pay/salon${pathname.slice('/pay'.length)}`;
      rewrittenUrl.search = search;
      return NextResponse.rewrite(rewrittenUrl, { request: { headers } });
    }
    return NextResponse.next({ request: { headers } });
  }

  // Block bot/scanner probes immediately with 404 (never touch backend/DB)
  if (BOT_SCANNER_PATTERN.test(pathname)) {
    return attachNoIndexHeaders(new NextResponse('Not Found', { status: 404 }));
  }

  // Let API routes, Next.js internals, and real static assets pass through untouched
  // (ensuring dot-slugs like `/rahul.priya` rewrite cleanly while `.js/.css/.png/.woff2` never rewrite)
  if (
    BYPASS_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)) ||
    STATIC_ASSET_EXT_RE.test(pathname)
  ) {
    return NextResponse.next();
  }

  // Forward normalized host header for server components (`getWeddingBasePath`)
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-wedding-host', hostname || 'localhost');
  const previewParam = request.nextUrl.searchParams.get('preview')?.trim();
  if (previewParam) {
    requestHeaders.set('x-wedding-preview-token', previewParam);
  }

  // Unified Full Tharo OS Wedding Planner routing (rewrites internally to `/` keeping URL bar clean):
  // - `weds.*` + `/` or `/planner` or `/weds` or `/weds/planner` -> Agency Overview Mode
  // - `weds.*` + `/<slug>/planner` or `/<slug>/planner-live` -> Active Wedding Context
  // - `localhost:3000` + `/weds/planner` or `/weds/<slug>/planner(-live)` -> Unified Shell
  if (isWeddingHost) {
    if (
      pathname === '/' ||
      pathname === '/planner' ||
      pathname === '/weds' ||
      pathname === '/weds/planner'
    ) {
      const plannerUrl = request.nextUrl.clone();
      plannerUrl.pathname = '/';
      plannerUrl.searchParams.set('vertical', 'wedding_os');
      return attachNoIndexHeaders(
        NextResponse.rewrite(plannerUrl, {
          request: { headers: requestHeaders },
        })
      );
    }
    const slugPlannerMatch = pathname.match(/^\/(?:weds\/)?([^/]+)\/planner(?:-live)?$/i);
    if (slugPlannerMatch?.[1]) {
      const plannerUrl = request.nextUrl.clone();
      plannerUrl.pathname = '/';
      plannerUrl.searchParams.set('vertical', 'wedding_os');
      plannerUrl.searchParams.set('wedding', slugPlannerMatch[1]);
      return attachNoIndexHeaders(
        NextResponse.rewrite(plannerUrl, {
          request: { headers: requestHeaders },
        })
      );
    }
    if (!isDirectWedsPath) {
      const rewrittenUrl = request.nextUrl.clone();
      rewrittenUrl.pathname = `/weds${pathname}`;
      rewrittenUrl.search = search;
      return attachNoIndexHeaders(
        NextResponse.rewrite(rewrittenUrl, {
          request: { headers: requestHeaders },
        })
      );
    }
  } else if (isDirectWedsPath) {
    if (pathname === '/weds/planner') {
      const plannerUrl = request.nextUrl.clone();
      plannerUrl.pathname = '/';
      plannerUrl.searchParams.set('vertical', 'wedding_os');
      return attachNoIndexHeaders(
        NextResponse.rewrite(plannerUrl, {
          request: { headers: requestHeaders },
        })
      );
    }
    const directPlannerMatch = pathname.match(/^\/weds\/([^/]+)\/planner(?:-live)?$/i);
    if (directPlannerMatch?.[1]) {
      const plannerUrl = request.nextUrl.clone();
      plannerUrl.pathname = '/';
      plannerUrl.searchParams.set('vertical', 'wedding_os');
      plannerUrl.searchParams.set('wedding', directPlannerMatch[1]);
      return attachNoIndexHeaders(
        NextResponse.rewrite(plannerUrl, {
          request: { headers: requestHeaders },
        })
      );
    }
  }

  return attachNoIndexHeaders(
    NextResponse.next({
      request: { headers: requestHeaders },
    })
  );
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
