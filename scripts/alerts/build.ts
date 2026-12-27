import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { buildDigest, renderDigest } from '@/lib/alerts';
import { DEFAULT_DATA_DIR, loadDataset } from '@/lib/data/load';
import { ALERTS } from '@/lib/site';

export interface BuildAlertsOptions {
  outDir: string;
  now: number;
  to: string;
  dataDir: string;
}

export async function runBuildAlerts(options: BuildAlertsOptions): Promise<{
  sent: boolean;
  subject?: string;
}> {
  const dataset = await loadDataset(options.dataDir);
  const digest = buildDigest(dataset.events, options.now);
  if (!digest) {
    console.log('Nothing due');
    return { sent: false };
  }

  const rendered = renderDigest(digest, options.to);
  await mkdir(options.outDir, { recursive: true });
  await Promise.all([
    writeFile(path.join(options.outDir, 'subject.txt'), `${rendered.subject}\n`, 'utf8'),
    writeFile(path.join(options.outDir, 'body.html'), rendered.html, 'utf8'),
    writeFile(path.join(options.outDir, 'body.txt'), `${rendered.text}\n`, 'utf8'),
    writeFile(path.join(options.outDir, 'to.txt'), `${options.to}\n`, 'utf8'),
  ]);

  return { sent: true, subject: rendered.subject };
}

function parseCliArgs(argv: string[]): BuildAlertsOptions {
  const { values } = parseArgs({
    args: argv,
    options: {
      out: { type: 'string' },
      now: { type: 'string' },
      to: { type: 'string' },
      data: { type: 'string' },
    },
    strict: true,
  });

  if (!values.out) {
    throw new Error(
      'Usage: pnpm alerts --out <dir> [--now <ISO timestamp>] [--to <address>] [--data <dir>]',
    );
  }

  const now = values.now ? Date.parse(values.now) : Date.now();
  if (Number.isNaN(now)) {
    throw new Error(`Invalid --now timestamp: "${values.now}"`);
  }

  return {
    outDir: path.resolve(values.out),
    now,
    to: values.to?.trim() || ALERTS.groupAddress,
    dataDir: values.data ? path.resolve(values.data) : DEFAULT_DATA_DIR,
  };
}

const isMain =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === path.resolve(import.meta.filename);

if (isMain) {
  runBuildAlerts(parseCliArgs(process.argv.slice(2))).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
