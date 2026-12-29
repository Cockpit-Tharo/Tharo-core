export const DEFAULT_META_GRAPH_VERSION = 'v27.0';

/**
 * Resolves the active Meta Graph API version dynamically from environment configuration
 * so test overrides and deployments apply without relying on import-time constants.
 */
export function getMetaGraphVersion(): string {
  const raw = (process.env.META_GRAPH_API_VERSION || DEFAULT_META_GRAPH_VERSION).trim();
  return raw || DEFAULT_META_GRAPH_VERSION;
}

export function getMetaGraphBaseUrl(): string {
  return `https://graph.facebook.com/${getMetaGraphVersion()}`;
}

export function buildMetaGraphUrl(path: string): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  return `${getMetaGraphBaseUrl()}${clean}`;
}
