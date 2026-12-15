// One official address: https://superherofirstaid.com. Old or alternate addresses get a
// permanent redirect there, keeping the page and query. Branch previews
// (<branch>-superhero.tbengels.workers.dev) are left alone so they stay testable.

export const CANONICAL_HOST = 'superherofirstaid.com';

const REDIRECT_HOSTS = new Set([
  'www.superherofirstaid.com',
  'superhero.tbengels.workers.dev', // the store's address before the custom domain
]);

// Returns the URL to redirect to, or null to serve the request as-is.
export function canonicalRedirect(url, method = 'GET') {
  // Only redirect page loads; a redirected POST (checkout) would lose its body.
  if (method !== 'GET' && method !== 'HEAD') return null;
  const wrongHost = REDIRECT_HOSTS.has(url.hostname);
  const insecure  = url.hostname === CANONICAL_HOST && url.protocol === 'http:';
  if (!wrongHost && !insecure) return null;
  return 'https://' + CANONICAL_HOST + url.pathname + url.search;
}
