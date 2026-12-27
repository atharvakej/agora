import { ALERTS, SITE, siteUrl } from '@/lib/site';
import { formatMonthDay, formatWeekday } from '@/lib/time/format';
import type { AlertEntry, DeadlineDigest } from './select';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pluralCalls(count: number): string {
  return count === 1 ? '1 call' : `${count} calls`;
}

export function buildSubject(digest: DeadlineDigest): string {
  const soonLabel = formatMonthDay(digest.soonEnd);
  const laterLabel = formatMonthDay(digest.laterEnd);
  if (digest.soon.length > 0 && digest.later.length > 0) {
    return `${SITE.name}: ${pluralCalls(digest.soon.length)} close by ${soonLabel}, ${digest.later.length} more by ${laterLabel}`;
  }
  if (digest.soon.length > 0) {
    return `${SITE.name}: ${pluralCalls(digest.soon.length)} close by ${soonLabel}`;
  }
  return `${SITE.name}: ${pluralCalls(digest.later.length)} close by ${laterLabel}`;
}

function sectionHeading(digest: DeadlineDigest, kind: 'soon' | 'later'): string {
  if (kind === 'soon') {
    const weekday = formatWeekday(digest.soonEnd, 'short');
    const day = formatMonthDay(digest.soonEnd);
    return `Closing by ${weekday}, ${day} (${digest.soon.length})`;
  }
  return `Closing ${formatMonthDay(digest.laterStart)} - ${formatMonthDay(digest.laterEnd)} (${digest.later.length})`;
}

function formatEntryMeta(entry: AlertEntry): string {
  const parts = [entry.eventDates];
  if (entry.location && entry.location !== 'Location to be announced') {
    parts.push(entry.location);
  }
  parts.push(entry.formatLabel);
  return parts.join(' · ');
}

function renderEntryText(entry: AlertEntry): string {
  const lines: string[] = [];
  const prefix = entry.unverified ? '[Unverified] ' : '';
  lines.push(`${prefix}${entry.title}`);
  lines.push(entry.organizer);
  for (const d of entry.deadlines) {
    if (d.isPrimary) {
      lines.push(`${d.label} ${d.formattedDate}, end of day (${d.zone}) · ${d.countdown}`);
    } else {
      lines.push(`${d.label} ${d.formattedDate}`);
    }
  }
  lines.push(formatEntryMeta(entry));
  lines.push(entry.links.map((l) => `${l.label}: ${l.url}`).join(' · '));
  return lines.join('\n');
}

export interface RenderedDigest {
  subject: string;
  text: string;
  html: string;
}

export function renderDigest(
  digest: DeadlineDigest,
  groupAddress: string = ALERTS.groupAddress,
): RenderedDigest {
  const subject = buildSubject(digest);
  const unsubscribeAddress = ALERTS.unsubscribeAddress(groupAddress);
  const openCallsUrl = siteUrl('?status=cfp-open');
  const subscribeUrl = siteUrl('subscribe/');

  const textSections: string[] = [];
  if (digest.soon.length > 0) {
    textSections.push(
      [
        sectionHeading(digest, 'soon').toUpperCase(),
        '',
        digest.soon.map(renderEntryText).join('\n\n'),
      ].join('\n'),
    );
  }
  if (digest.later.length > 0) {
    textSections.push(
      [
        sectionHeading(digest, 'later').toUpperCase(),
        '',
        digest.later.map(renderEntryText).join('\n\n'),
      ].join('\n'),
    );
  }
  if (digest.moreCount > 0) {
    textSections.push(
      `${pluralCalls(digest.moreCount)} more close later. See all open calls on ${SITE.name}: ${openCallsUrl}`,
    );
  }

  const textFooter = [
    '---',
    "Deadlines mean the end of the stated day in the organizer's time zone. Always check the official call before submitting, because some calls close at a specific time of day that Agora does not model yet.",
    `Calendar feeds: ${subscribeUrl}`,
    `Unsubscribe: mailto:${unsubscribeAddress}`,
  ].join('\n');

  const text = [...textSections, textFooter].join('\n\n');

  const renderEntryHtml = (entry: AlertEntry) => {
    const titleHtml = entry.unverified
      ? `<span style="display:inline-block;margin-right:6px;padding:1px 6px;border-radius:4px;background:#f8e9e1;color:#954322;font-size:11px;font-weight:600;vertical-align:middle;" class="badge-unverified">[Unverified]</span>${escapeHtml(entry.title)}`
      : escapeHtml(entry.title);
    const deadlineRows = entry.deadlines
      .map((d) =>
        d.isPrimary
          ? `<div style="margin:6px 0 0;font-size:14px;line-height:1.45;color:#1c1917;" class="text-primary"><strong>${escapeHtml(d.label)} ${escapeHtml(d.formattedDate)}</strong>, end of day (${escapeHtml(d.zone)}) &middot; <span style="color:#b4532a;font-weight:600;" class="accent">${escapeHtml(d.countdown)}</span></div>`
          : `<div style="margin:2px 0 0;font-size:13px;line-height:1.45;color:#57534e;" class="text-muted">${escapeHtml(d.label)} ${escapeHtml(d.formattedDate)}</div>`,
      )
      .join('\n');
    const linksHtml = entry.links
      .map(
        (l) =>
          `<a href="${escapeHtml(l.url)}" style="color:#b4532a;text-decoration:underline;text-underline-offset:2px;" class="accent">${escapeHtml(l.label)}</a>`,
      )
      .join(' <span style="color:#a8a29e;">&middot;</span> ');

    return `
      <div style="margin:0 0 18px;padding:16px 18px;background:#ffffff;border:1px solid #e7e5e4;border-radius:10px;" class="card">
        <div style="font-family:Georgia,'Times New Roman',serif;font-size:17px;font-weight:600;line-height:1.35;margin:0 0 4px;">
          <a href="${escapeHtml(entry.agoraUrl)}" style="color:#0c0a09;text-decoration:none;" class="text-heading">${titleHtml}</a>
        </div>
        <div style="font-size:13px;color:#57534e;line-height:1.4;" class="text-muted">${escapeHtml(entry.organizer)}</div>
        ${deadlineRows}
        <div style="margin:6px 0 0;font-size:13px;color:#57534e;line-height:1.4;" class="text-muted">${escapeHtml(formatEntryMeta(entry))}</div>
        <div style="margin:8px 0 0;font-size:13px;line-height:1.5;">${linksHtml}</div>
      </div>`.trim();
  };

  const renderSectionHtml = (kind: 'soon' | 'later', entries: AlertEntry[]) => {
    if (entries.length === 0) return '';
    return `
      <h2 style="margin:24px 0 12px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#954322;" class="accent-strong">${escapeHtml(sectionHeading(digest, kind))}</h2>
      ${entries.map(renderEntryHtml).join('\n')}`.trim();
  };

  const moreHtml =
    digest.moreCount > 0
      ? `<p style="margin:20px 0 0;font-size:14px;line-height:1.5;color:#44403c;" class="text-primary">${escapeHtml(pluralCalls(digest.moreCount))} more close later. <a href="${escapeHtml(openCallsUrl)}" style="color:#b4532a;text-decoration:underline;" class="accent">See all open calls on ${escapeHtml(SITE.name)}</a>.</p>`
      : '';

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    <title>${escapeHtml(subject)}</title>
    <style>
      @media (prefers-color-scheme: dark) {
        body, .email-bg { background-color: #0c0a09 !important; color: #f5f5f4 !important; }
        .card { background-color: #1c1917 !important; border-color: #292524 !important; }
        .text-heading, .text-primary { color: #fafaf9 !important; }
        .text-muted { color: #a8a29e !important; }
        .accent, .accent-strong { color: #d78463 !important; }
        .badge-unverified { background-color: #38170c !important; color: #f0d0c0 !important; }
        .footer-border { border-color: #292524 !important; }
      }
    </style>
  </head>
  <body class="email-bg" style="margin:0;padding:0;background:#fafaf9;color:#1c1917;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <div style="max-width:600px;margin:0 auto;padding:24px 16px 36px;">
      <div style="padding:0 0 16px;border-bottom:2px solid #b4532a;">
        <div style="font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:600;color:#0c0a09;line-height:1.2;" class="text-heading">${escapeHtml(SITE.name)}</div>
        <div style="margin:4px 0 0;font-size:14px;color:#57534e;line-height:1.4;" class="text-muted">Weekly call-for-papers deadline digest</div>
      </div>
      ${renderSectionHtml('soon', digest.soon)}
      ${renderSectionHtml('later', digest.later)}
      ${moreHtml}
      <div class="footer-border text-muted" style="margin:28px 0 0;padding:16px 0 0;border-top:1px solid #e7e5e4;font-size:12px;line-height:1.55;color:#57534e;">
        <p style="margin:0 0 8px;">Deadlines mean the end of the stated day in the organizer&rsquo;s time zone. Always check the official call before submitting, because some calls close at a specific time of day that Agora does not model yet.</p>
        <p style="margin:0;">
          <a href="${escapeHtml(subscribeUrl)}" style="color:#b4532a;text-decoration:underline;" class="accent">Calendar feeds</a>
          &middot;
          <a href="${escapeHtml(`mailto:${unsubscribeAddress}`)}" style="color:#b4532a;text-decoration:underline;" class="accent">Unsubscribe</a>
        </p>
      </div>
    </div>
  </body>
</html>
`;

  return { subject, text, html };
}
