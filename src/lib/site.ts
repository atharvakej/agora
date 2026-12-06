export const SITE = {
  name: 'Agora',
  tagline: 'Academic conferences and calls for papers, in one place.',
  description:
    'Agora tracks upcoming academic conferences, workshops, and calls for papers, starting with sociology.',
  repoUrl: 'https://github.com/atharvakej/agora',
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
