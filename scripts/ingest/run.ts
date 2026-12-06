import { writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { DEFAULT_DATA_DIR } from '@/lib/data/load';
import { utcDateString } from '@/lib/time/deadline';
import { ADAPTERS } from './adapters';
import { createPoliteFetcher } from './http';
import { renderReport, runIngest } from './pipeline';

const USAGE = `Usage: pnpm ingest [--dry-run] [--limit N] [--source ID ...] [--report FILE]

  --dry-run      Fetch and report, but do not write event files.
  --limit N      Max listings fetched per source (default 25).
  --source ID    Run only these sources (available: ${ADAPTERS.map((a) => a.id).join(', ')}).
  --report FILE  Write a Markdown report (used as the pull request body).`;

const { values } = parseArgs({
  options: {
    'dry-run': { type: 'boolean', default: false },
    limit: { type: 'string', default: '25' },
    source: { type: 'string', multiple: true },
    report: { type: 'string' },
    help: { type: 'boolean', default: false },
  },
});

if (values.help) {
  console.log(USAGE);
  process.exit(0);
}

const maxItems = Number(values.limit);
if (!Number.isInteger(maxItems) || maxItems < 1) {
  console.error(`--limit must be a positive integer.\n\n${USAGE}`);
  process.exit(2);
}

const unknown = (values.source ?? []).filter((id) => !ADAPTERS.some((a) => a.id === id));
if (unknown.length > 0) {
  console.error(`Unknown source(s): ${unknown.join(', ')}.\n\n${USAGE}`);
  process.exit(2);
}
const adapters = values.source?.length
  ? ADAPTERS.filter((a) => values.source?.includes(a.id))
  : ADAPTERS;

const report = await runIngest({
  dataDir: DEFAULT_DATA_DIR,
  adapters,
  fetchText: createPoliteFetcher(),
  today: utcDateString(Date.now()),
  maxItems,
  dryRun: values['dry-run'],
  log: (message) => console.log(message),
});

console.log(
  `\n${report.dryRun ? '[dry run] ' : ''}${report.added.length} new, ` +
    `${report.skipped.length} skipped, ${report.warnings.length} warning(s), ` +
    `${report.failures.length} source failure(s).`,
);
for (const { file, notes } of report.added) {
  console.log(`  + ${file}${notes.length ? `\n      ${notes.join('\n      ')}` : ''}`);
}
for (const { sourceUrl, reason } of report.skipped) console.log(`  - ${sourceUrl}: ${reason}`);
for (const { source, message } of report.warnings) console.log(`  ! ${source}: ${message}`);

if (values.report) await writeFile(values.report, renderReport(report));

if (report.sourcesRun.length > 0 && report.failures.length === report.sourcesRun.length) {
  process.exit(1);
}
