/** Prefixes a site-relative path with the configured base ("/agora" on GitHub Pages). */
export function withBase(path: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  const suffix = path.replace(/^\/+/, '');
  return `${base}/${suffix}`;
}

export const eventPath = (id: string) => withBase(`events/${id}/`);
