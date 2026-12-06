const TRACKING_PARAM = /^(utm_|fbclid$|gclid$|mc_)/i;

/**
 * Canonical key for comparing URLs: ignores protocol, `www.`, trailing slashes,
 * fragments, and tracking parameters. Returns the trimmed input if it is not a URL.
 */
export function normalizeUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return raw.trim().toLowerCase();
  }
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const params = [...url.searchParams.entries()]
    .filter(([key]) => !TRACKING_PARAM.test(key))
    .sort(([a], [b]) => a.localeCompare(b));
  const query = params.length ? `?${new URLSearchParams(params).toString()}` : '';
  const pathname = url.pathname.replace(/\/+$/, '');
  return `${host}${url.port ? `:${url.port}` : ''}${pathname}${query}`;
}
