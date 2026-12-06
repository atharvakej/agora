import path from 'node:path';
import { z } from 'zod';
import { DataValidationError, readDataset } from '@/lib/data/load';
import { EventSchema, type AgoraEvent } from '@/lib/schema';
import { listDeadlines } from '@/lib/time/deadline';
import { formatDateRange, formatIsoDate } from '@/lib/time/format';
import { createDedupeIndex } from './dedupe';
import type { FetchText } from './http';
import { readIgnoredUrls } from './ignore';
import type { IngestContext, SourceAdapter } from './types';
import { eventFilePath, writeEventFile } from './write';

export interface IngestOptions {
  dataDir: string;
  adapters: SourceAdapter[];
  fetchText: FetchText;
  today: string;
  maxItems: number;
  dryRun: boolean;
  log?: (message: string) => void;
}

export interface AddedEvent {
  source: string;
  file: string;
  event: AgoraEvent;
  notes: string[];
}

export interface IngestReport {
  today: string;
  dryRun: boolean;
  sourcesRun: string[];
  added: AddedEvent[];
  skipped: { source: string; sourceUrl: string; reason: string }[];
  failures: { source: string; error: string }[];
}

function uniqueId(id: string, used: Set<string>): string {
  if (!used.has(id)) return id;
  let n = 2;
  while (used.has(`${id}-${n}`)) n++;
  return `${id}-${n}`;
}

export async function runIngest(options: IngestOptions): Promise<IngestReport> {
  const { dataDir, adapters, fetchText, today, maxItems, dryRun, log = () => {} } = options;
  const { dataset, issues } = await readDataset(dataDir);
  if (issues.length > 0) throw new DataValidationError(issues);

  const index = createDedupeIndex(dataset.events, await readIgnoredUrls(dataDir));
  const usedIds = new Set(dataset.events.map((e) => e.id));
  const disciplineIds = new Set(dataset.disciplines.map((d) => d.id));
  const report: IngestReport = {
    today,
    dryRun,
    sourcesRun: [],
    added: [],
    skipped: [],
    failures: [],
  };
  const ctx: IngestContext = {
    today,
    maxItems,
    fetchText,
    isKnownSource: (url) => index.isKnownSource(url),
    log,
  };

  for (const adapter of adapters) {
    report.sourcesRun.push(adapter.id);
    const skip = (sourceUrl: string, reason: string) =>
      report.skipped.push({ source: adapter.id, sourceUrl, reason });

    let raws: unknown[];
    try {
      raws = await adapter.fetchRaw(ctx);
    } catch (error) {
      report.failures.push({ source: adapter.id, error: (error as Error).message });
      log(`${adapter.id}: failed: ${(error as Error).message}`);
      continue;
    }

    for (const raw of raws) {
      let result;
      try {
        result = adapter.normalize(raw, ctx);
      } catch (error) {
        skip('(unknown)', `normalize threw: ${(error as Error).message}`);
        continue;
      }
      if (!result.ok) {
        skip(result.sourceUrl, result.reason);
        continue;
      }

      const { candidate } = result;
      const parsed = EventSchema.safeParse(candidate.event);
      if (!parsed.success) {
        skip(candidate.sourceUrl, `failed validation: ${z.prettifyError(parsed.error)}`);
        continue;
      }
      if (!disciplineIds.has(parsed.data.discipline)) {
        skip(candidate.sourceUrl, `unknown discipline "${parsed.data.discipline}"`);
        continue;
      }
      const duplicate = index.findDuplicate(parsed.data, candidate.sourceUrl);
      if (duplicate) {
        skip(candidate.sourceUrl, `duplicate: ${duplicate}`);
        continue;
      }

      const event: AgoraEvent = { ...parsed.data, id: uniqueId(parsed.data.id, usedIds) };
      index.add(event, candidate.sourceUrl);
      usedIds.add(event.id);

      const header = [
        `Auto-discovered from ${adapter.name} on ${today}.`,
        'Review every field against the official website before merging.',
      ];
      const file = dryRun
        ? eventFilePath(dataDir, event)
        : await writeEventFile(dataDir, event, header);
      report.added.push({
        source: adapter.id,
        file: path.relative(dataDir, file),
        event,
        notes: candidate.notes,
      });
    }
    log(`${adapter.id}: ${raws.length} fetched, ${report.added.length} new so far`);
  }

  return report;
}

const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\n/g, ' ');

/** Markdown summary used as the body of the ingestion pull request. */
export function renderReport(report: IngestReport): string {
  const lines: string[] = [
    `## Auto-discovered events (${report.today})`,
    '',
    'Opened by the scheduled ingestion workflow. Nothing here is published until this pull request is merged.',
    '',
    '### Review checklist',
    '',
    '- [ ] Each event is a genuine academic event, not a predatory or pay-to-present conference.',
    '- [ ] Dates, deadlines, location, and organizer match the official website.',
    '- [ ] `subfields` are set, and `provenance.status` is `verified` for events you checked.',
    '- [ ] Rejected events are deleted from this branch and added to `data/ingest/ignore.yaml`.',
    '',
    `### New events (${report.added.length})`,
    '',
  ];

  if (report.added.length === 0) {
    lines.push('No new events this run.', '');
  } else {
    lines.push('| Event | Dates | Next deadline | Links |', '| --- | --- | --- | --- |');
    for (const { event } of report.added) {
      const next = listDeadlines(event.cfp).find((d) => d.date >= report.today);
      lines.push(
        `| ${cell(event.shortName ?? event.title)}<br>\`${event.id}\` ` +
          `| ${formatDateRange(event.dates.start, event.dates.end)} ` +
          `| ${next ? formatIsoDate(next.date) : 'none listed'} ` +
          `| [website](${event.websiteUrl})` +
          (event.provenance.sourceUrl ? ` · [source](${event.provenance.sourceUrl})` : '') +
          ' |',
      );
    }
    lines.push('');
    const withNotes = report.added.filter((a) => a.notes.length > 0);
    if (withNotes.length > 0) {
      lines.push('#### Notes for reviewers', '');
      for (const { event, notes } of withNotes) {
        lines.push(`- \`${event.id}\`: ${notes.join(' ')}`);
      }
      lines.push('');
    }
  }

  if (report.skipped.length > 0) {
    lines.push(
      `<details><summary>Skipped listings (${report.skipped.length})</summary>`,
      '',
      ...report.skipped.map((s) => `- ${s.sourceUrl}: ${cell(s.reason)}`),
      '',
      '</details>',
      '',
    );
  }

  if (report.failures.length > 0) {
    lines.push(
      '### Source failures',
      '',
      ...report.failures.map((f) => `- **${f.source}**: ${cell(f.error)}`),
      '',
    );
  }

  return lines.join('\n');
}
