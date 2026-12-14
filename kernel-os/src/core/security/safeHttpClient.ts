import axios, { AxiosRequestConfig, AxiosResponse } from 'axios';
import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

export class SsrfBlockedError extends Error {
  public readonly code = 'SSRF_BLOCKED';
  constructor(message: string) {
    super(message);
    this.name = 'SsrfBlockedError';
  }
}

export interface SafeUrlOptions {
  /** Allow http:// in non-production (default: false in prod, true only if explicitly enabled). */
  allowHttp?: boolean;
  /** Optional allowlist of exact hostnames (lowercase). */
  allowedHosts?: string[];
  /** Optional custom DNS resolver (primarily for deterministic unit tests). */
  dnsLookup?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
}

export interface ValidatedSafeUrl {
  url: URL;
  pinnedAddress: string;
  pinnedFamily: 4 | 6;
}

function ipv4ToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const oct = Number(part);
    if (oct < 0 || oct > 255) return null;
    num = ((num << 8) | oct) >>> 0;
  }
  return num;
}

function inIpv4Cidr(ipInt: number, base: string, prefixBits: number): boolean {
  const baseInt = ipv4ToInt(base);
  if (baseInt === null) return false;
  const mask = prefixBits === 0 ? 0 : (~0 << (32 - prefixBits)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

/**
 * Returns true if the IPv4 or IPv6 address is private, loopback, link-local,
 * metadata, CGNAT, multicast, or otherwise non-routable on the public Internet.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = String(rawIp || '').trim().toLowerCase();
  if (!ip) return true;

  // Strip IPv6 zone index if present (e.g. fe80::1%eth0)
  const cleanIp = ip.split('%')[0];
  const version = net.isIP(cleanIp);
  if (version === 4) {
    const intVal = ipv4ToInt(cleanIp);
    if (intVal === null) return true;
    return (
      inIpv4Cidr(intVal, '0.0.0.0', 8) ||        // "This" network
      inIpv4Cidr(intVal, '10.0.0.0', 8) ||       // RFC1918
      inIpv4Cidr(intVal, '100.64.0.0', 10) ||    // Carrier-grade NAT (RFC6598)
      inIpv4Cidr(intVal, '127.0.0.0', 8) ||      // Loopback
      inIpv4Cidr(intVal, '169.254.0.0', 16) ||   // Link-local / Cloud metadata
      inIpv4Cidr(intVal, '172.16.0.0', 12) ||    // RFC1918
      inIpv4Cidr(intVal, '192.0.0.0', 24) ||     // IETF protocol assignments
      inIpv4Cidr(intVal, '192.0.2.0', 24) ||     // TEST-NET-1
      inIpv4Cidr(intVal, '192.168.0.0', 16) ||   // RFC1918
      inIpv4Cidr(intVal, '198.18.0.0', 15) ||    // Benchmark
      inIpv4Cidr(intVal, '198.51.100.0', 24) ||  // TEST-NET-2
      inIpv4Cidr(intVal, '203.0.113.0', 24) ||   // TEST-NET-3
      inIpv4Cidr(intVal, '224.0.0.0', 4) ||      // Multicast
      inIpv4Cidr(intVal, '240.0.0.0', 4)         // Reserved / Broadcast
    );
  }

  if (version === 6) {
    if (cleanIp === '::' || cleanIp === '::1') return true;
    // IPv4-mapped IPv6 (e.g. ::ffff:127.0.0.1 or ::ffff:7f00:1)
    if (cleanIp.startsWith('::ffff:')) {
      const tail = cleanIp.slice('::ffff:'.length);
      if (net.isIP(tail) === 4) {
        return isPrivateOrReservedIp(tail);
      }
      const hexParts = tail.split(':');
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (Number.isFinite(hi) && Number.isFinite(lo)) {
          const mapped = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
          return isPrivateOrReservedIp(mapped);
        }
      }
      return true;
    }
    // Unique local (fc00::/7 -> fc.. or fd..), link-local (fe80::/10 -> fe8..feb), multicast (ff..), documentation (2001:db8::/32)
    if (
      cleanIp.startsWith('fc') ||
      cleanIp.startsWith('fd') ||
      /^fe[89ab]/.test(cleanIp) ||
      cleanIp.startsWith('ff') ||
      cleanIp.startsWith('2001:db8:') ||
      cleanIp.startsWith('2001:0db8:')
    ) {
      return true;
    }
    return false;
  }

  // Non-IP string treated as unsafe
  return true;
}

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
  'instance-data',
]);

/**
 * Strictly validates that a URL targets the official Twilio API host over HTTPS
 * before attaching HTTP Basic Auth credentials.
 */
export function isTwilioApiUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'api.twilio.com' || host.endsWith('.twilio.com');
  } catch {
    return false;
  }
}

/**
 * Validates URL scheme, hostname, and resolves DNS once, verifying that EVERY
 * returned A/AAAA record is a public routable IP. Returns the pinned IP so the
 * HTTP(S) agent connects directly to that validated IP (preventing DNS rebinding TOCTOU).
 */
export async function assertSafeOutboundUrl(
  rawUrl: string,
  options: SafeUrlOptions = {}
): Promise<ValidatedSafeUrl> {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    throw new SsrfBlockedError('Outbound URL is required.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new SsrfBlockedError('Invalid outbound URL.');
  }

  const allowHttp =
    options.allowHttp === true && process.env.NODE_ENV !== 'production';
  if (parsed.protocol !== 'https:' && !(allowHttp && parsed.protocol === 'http:')) {
    throw new SsrfBlockedError(`Disallowed URL protocol "${parsed.protocol}". Only https: is permitted.`);
  }

  if (parsed.username || parsed.password) {
    throw new SsrfBlockedError('Embedded URL credentials are not allowed.');
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new SsrfBlockedError(`Blocked internal hostname "${hostname}".`);
  }

  if (Array.isArray(options.allowedHosts) && options.allowedHosts.length > 0) {
    const allowed = options.allowedHosts.map((h) => h.toLowerCase());
    if (!allowed.includes(hostname)) {
      throw new SsrfBlockedError(`Hostname "${hostname}" is not in allowed host list.`);
    }
  }

  // If hostname is a raw IP literal, validate directly without DNS
  const literalFamily = net.isIP(hostname);
  if (literalFamily === 4 || literalFamily === 6) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new SsrfBlockedError(`Blocked private or reserved IP address "${hostname}".`);
    }
    return {
      url: parsed,
      pinnedAddress: hostname,
      pinnedFamily: literalFamily,
    };
  }

  const lookupFn =
    options.dnsLookup ||
    (async (host: string) => dns.lookup(host, { all: true, verbatim: true }));

  let records: Array<{ address: string; family: number }>;
  try {
    records = await lookupFn(hostname);
  } catch (err: any) {
    throw new SsrfBlockedError(`DNS resolution failed for "${hostname}": ${err?.message || 'unknown error'}`);
  }

  if (!Array.isArray(records) || records.length === 0) {
    throw new SsrfBlockedError(`No DNS records resolved for "${hostname}".`);
  }

  for (const rec of records) {
    if (!rec?.address || isPrivateOrReservedIp(rec.address)) {
      throw new SsrfBlockedError(
        `Blocked outbound request: "${hostname}" resolved to non-public IP "${rec?.address || 'unknown'}".`
      );
    }
  }

  const first = records[0];
  return {
    url: parsed,
    pinnedAddress: first.address,
    pinnedFamily: first.family === 6 ? 6 : 4,
  };
}

/**
 * Synchronous syntactic URL check (for fast API validation before async DNS checks).
 */
export function assertSafeOutboundUrlSyntax(
  rawUrl: string,
  options: { allowHttp?: boolean } = {}
): URL {
  let parsed: URL;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new SsrfBlockedError('Invalid outbound URL.');
  }
  const allowHttp = options.allowHttp === true && process.env.NODE_ENV !== 'production';
  if (parsed.protocol !== 'https:' && !(allowHttp && parsed.protocol === 'http:')) {
    throw new SsrfBlockedError(`Disallowed URL protocol "${parsed.protocol}". Only https: is permitted.`);
  }
  if (parsed.username || parsed.password) {
    throw new SsrfBlockedError('Embedded URL credentials are not allowed.');
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new SsrfBlockedError(`Blocked internal hostname "${hostname}".`);
  }
  if (net.isIP(hostname) && isPrivateOrReservedIp(hostname)) {
    throw new SsrfBlockedError(`Blocked private or reserved IP address "${hostname}".`);
  }
  return parsed;
}

function createPinnedAgents(validated: ValidatedSafeUrl) {
  const pinnedLookup: any = (
    _hostname: string,
    optionsOrCb: any,
    maybeCb?: any
  ) => {
    const cb = typeof optionsOrCb === 'function' ? optionsOrCb : maybeCb;
    const opts = typeof optionsOrCb === 'object' && optionsOrCb !== null ? optionsOrCb : {};
    if (opts.all) {
      cb(null, [{ address: validated.pinnedAddress, family: validated.pinnedFamily }]);
    } else {
      cb(null, validated.pinnedAddress, validated.pinnedFamily);
    }
  };

  return {
    httpAgent: new http.Agent({ keepAlive: false, lookup: pinnedLookup }),
    httpsAgent: new https.Agent({
      keepAlive: false,
      lookup: pinnedLookup,
      servername: validated.url.hostname,
    }),
  };
}

export interface SafeAxiosOptions extends AxiosRequestConfig {
  allowHttp?: boolean;
  allowedHosts?: string[];
  dnsLookup?: SafeUrlOptions['dnsLookup'];
  maxResponseBytes?: number;
}

/**
 * Executes an outbound HTTP(S) request pinned to the DNS-validated public IP,
 * with redirects disabled (`maxRedirects: 0`) and response size bounded.
 */
export async function safeAxiosRequest<T = any>(
  rawUrl: string,
  config: SafeAxiosOptions = {}
): Promise<AxiosResponse<T>> {
  const {
    allowHttp,
    allowedHosts,
    dnsLookup,
    maxResponseBytes = 10 * 1024 * 1024, // 10 MB default cap
    ...axiosCfg
  } = config;

  const validated = await assertSafeOutboundUrl(rawUrl, {
    allowHttp,
    allowedHosts,
    dnsLookup,
  });

  const { httpAgent, httpsAgent } = createPinnedAgents(validated);
  const res = await axios.request<T>({
    ...axiosCfg,
    url: validated.url.toString(),
    httpAgent,
    httpsAgent,
    maxRedirects: 0,
    maxContentLength: axiosCfg.maxContentLength ?? maxResponseBytes,
    maxBodyLength: axiosCfg.maxBodyLength ?? maxResponseBytes,
    timeout: axiosCfg.timeout ?? 10000,
    validateStatus:
      axiosCfg.validateStatus ??
      ((status) => status >= 200 && status < 300),
  });

  if (res.status >= 300 && res.status < 400) {
    throw new SsrfBlockedError(`Blocked outbound redirect (HTTP ${res.status}).`);
  }
  return res;
}

/**
 * Executes a GET request following up to `maxHops` HTTP redirects while running full
 * SSRF URL + DNS private-IP + IP-pinning checks on every single hop.
 */
export async function safeFollowGet(
  rawUrl: string,
  config: SafeAxiosOptions & { maxHops?: number } = {}
): Promise<{ finalUrl: string; status: number; headers: Record<string, any>; text: string }> {
  const {
    allowHttp,
    allowedHosts,
    dnsLookup,
    maxResponseBytes = 2 * 1024 * 1024,
    maxHops = 5,
    ...axiosCfg
  } = config;

  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxHops; hop++) {
    const validated = await assertSafeOutboundUrl(currentUrl, {
      allowHttp,
      allowedHosts,
      dnsLookup,
    });
    const { httpAgent, httpsAgent } = createPinnedAgents(validated);
    const res = await axios.request<string>({
      ...axiosCfg,
      method: 'GET',
      url: validated.url.toString(),
      httpAgent,
      httpsAgent,
      maxRedirects: 0,
      maxContentLength: maxResponseBytes,
      maxBodyLength: maxResponseBytes,
      timeout: axiosCfg.timeout ?? 8000,
      responseType: 'text',
      transformResponse: [(d) => (typeof d === 'string' ? d : String(d ?? ''))],
      validateStatus: (status) => status >= 200 && status < 400,
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers?.location;
      if (!location || typeof location !== 'string') {
        return {
          finalUrl: validated.url.toString(),
          status: res.status,
          headers: res.headers as Record<string, any>,
          text: typeof res.data === 'string' ? res.data : '',
        };
      }
      currentUrl = new URL(location, validated.url).toString();
      continue;
    }

    return {
      finalUrl: validated.url.toString(),
      status: res.status,
      headers: res.headers as Record<string, any>,
      text: typeof res.data === 'string' ? res.data : '',
    };
  }

  throw new SsrfBlockedError('Too many redirects when resolving external URL.');
}
