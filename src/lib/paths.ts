/** Prefixes a site-relative path with the configured base ("/agora" on GitHub Pages). */
export function withBase(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  const suffix = path.replace(/^\/+/, '');
  return `${base}/${suffix}`;
}

export const eventPath = (id: string) => withBase(`events/${id}/`);

/** Absolute URL of a site-relative path, for links read outside the site (calendar files). */
export function absoluteUrl(path: string, site: URL | undefined): string {
  if (!site) throw new Error('set `site` in astro.config.mjs to build absolute URLs');
  return new URL(withBase(path), site).href;
}
