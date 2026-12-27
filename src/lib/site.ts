export const SITE = {
  name: 'Agora',
  tagline: 'Academic conferences and calls for papers, in one place.',
  description:
    'Agora tracks upcoming academic conferences, workshops, and calls for papers, starting with sociology.',
  origin: 'https://atharvakej.github.io',
  base: '/agora',
  repoUrl: 'https://github.com/atharvakej/agora',
} as const;

/** Absolute URL for a site-relative path, usable outside Astro (e.g. Node CLI scripts). */
export function siteUrl(path = ''): string {
  const base = SITE.base.replace(/\/+$/, '');
  const suffix = path.replace(/^\/+/, '');
  return new URL(`${base}/${suffix}`, SITE.origin).href;
}

function groupCommandAddress(address: string, command: 'subscribe' | 'unsubscribe'): string {
  const at = address.indexOf('@');
  if (at === -1) return address;
  return `${address.slice(0, at)}+${command}${address.slice(at)}`;
}

// TODO(#18): replace placeholder once the Google Group is created.
const DEFAULT_ALERTS_GROUP = 'agora-deadline-alerts@googlegroups.com';

export const ALERTS = {
  groupAddress: DEFAULT_ALERTS_GROUP,
  subscribeAddress: (address: string = DEFAULT_ALERTS_GROUP) =>
    groupCommandAddress(address, 'subscribe'),
  unsubscribeAddress: (address: string = DEFAULT_ALERTS_GROUP) =>
    groupCommandAddress(address, 'unsubscribe'),
} as const;

export const LICENSES = {
  code: { id: 'MIT', name: 'MIT', url: `${SITE.repoUrl}/blob/main/LICENSE` },
  data: {
    id: 'CC-BY-SA-4.0',
    name: 'CC BY-SA 4.0',
    url: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attribution:
      'Agora contributors (https://github.com/atharvakej/agora). Events with provenance.source ' +
      '"wikicfp" are derived from WikiCFP (http://www.wikicfp.com), licensed CC BY-SA 3.0.',
  },
} as const;

const newIssue = (template: string, params: Record<string, string> = {}) =>
  `${SITE.repoUrl}/issues/new?${new URLSearchParams({ template, ...params }).toString()}`;

export const submitConferenceUrl = () => newIssue('submit-conference.yml');

export const reportIssueUrl = (event?: { id: string; title: string }) =>
  newIssue(
    'report-issue.yml',
    event ? { title: `[Correction] ${event.title}`, 'event-id': event.id } : {},
  );

export const contributingUrl = `${SITE.repoUrl}/blob/main/CONTRIBUTING.md`;
