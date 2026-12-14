/**
 * Validates and sanitizes href values before binding into <a> tags.
 * Permits only http:, https:, mailto:, tel:, and single-leading-slash relative paths ('/').
 * Blocks javascript:, data:, vbscript:, file:, protocol-relative ('//'), backslash ('/\'), and malformed URIs.
 */
export function sanitizeHref(raw?: string | null): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;

  // Strip control characters and whitespace when checking scheme prefixes
  // eslint-disable-next-line no-control-regex
  const normalizedForScheme = trimmed.replace(/[\u0000-\u001F\u007F\s]+/g, '');
  if (!normalizedForScheme) return undefined;

  if (trimmed.startsWith('/')) {
    return /^\/(?![/\\])/.test(trimmed) ? trimmed : undefined;
  }

  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(normalizedForScheme);
  if (!schemeMatch) return undefined;

  const scheme = schemeMatch[1].toLowerCase();
  if (scheme === 'http' || scheme === 'https') {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
      return undefined;
    } catch {
      return undefined;
    }
  }

  if (scheme === 'mailto' || scheme === 'tel') {
    // eslint-disable-next-line no-control-regex
    if (/[\u0000-\u001F\u007F]/.test(trimmed)) return undefined;
    return trimmed;
  }

  return undefined;
}
