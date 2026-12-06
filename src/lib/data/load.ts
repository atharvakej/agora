import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import { DisciplinesFileSchema, EventSchema, type AgoraEvent, type Discipline } from '@/lib/schema';
import { checkDataset, type DataIssue, type LocatedEvent } from './check';

export const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'data');

export interface Dataset {
  disciplines: Discipline[];
  events: AgoraEvent[];
}

export interface DatasetReadResult {
  dataset: Dataset;
  located: LocatedEvent[];
  issues: DataIssue[];
}

export class DataValidationError extends Error {
  constructor(readonly issues: DataIssue[]) {
    super(
      `Agora data is invalid (${issues.length} issue${issues.length === 1 ? '' : 's'}):\n` +
        issues.map((i) => `  - ${i.file}: ${i.message}`).join('\n'),
    );
    this.name = 'DataValidationError';
  }
}

async function readYaml(file: string): Promise<unknown> {
  return parse(await readFile(file, 'utf8'));
}

async function listEventFiles(eventsDir: string): Promise<string[]> {
  const entries = await readdir(eventsDir, { recursive: true, withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && /\.ya?ml$/.test(e.name))
    .map((e) => path.join(e.parentPath, e.name))
    .sort();
}

/** Reads and validates everything under `dataDir`, collecting every issue instead of stopping at the first. */
export async function readDataset(dataDir: string = DEFAULT_DATA_DIR): Promise<DatasetReadResult> {
  const issues: DataIssue[] = [];
  const rel = (file: string) => path.relative(dataDir, file);

  const disciplinesFile = path.join(dataDir, 'disciplines.yaml');
  const disciplinesResult = DisciplinesFileSchema.safeParse(await readYaml(disciplinesFile));
  const disciplines = disciplinesResult.success ? disciplinesResult.data.disciplines : [];
  if (!disciplinesResult.success) {
    issues.push({ file: rel(disciplinesFile), message: z.prettifyError(disciplinesResult.error) });
  }

  const located: LocatedEvent[] = [];
  const eventsDir = path.join(dataDir, 'events');
  for (const file of await listEventFiles(eventsDir)) {
    let raw: unknown;
    try {
      raw = await readYaml(file);
    } catch (error) {
      issues.push({ file: rel(file), message: `invalid YAML: ${(error as Error).message}` });
      continue;
    }

    const result = EventSchema.safeParse(raw);
    if (!result.success) {
      issues.push({ file: rel(file), message: z.prettifyError(result.error) });
      continue;
    }

    const event = result.data;
    const expectedName = path.basename(file).replace(/\.ya?ml$/, '');
    if (event.id !== expectedName) {
      issues.push({
        file: rel(file),
        message: `id "${event.id}" must match file name "${expectedName}"`,
      });
    }
    const disciplineDir = path.relative(eventsDir, file).split(path.sep)[0];
    if (disciplineDir !== event.discipline) {
      issues.push({
        file: rel(file),
        message: `discipline "${event.discipline}" must match folder "events/${disciplineDir}"`,
      });
    }
    located.push({ file: rel(file), event });
  }

  issues.push(...checkDataset(located, disciplines));

  return { dataset: { disciplines, events: located.map((l) => l.event) }, located, issues };
}

export async function loadDataset(dataDir: string = DEFAULT_DATA_DIR): Promise<Dataset> {
  const { dataset, issues } = await readDataset(dataDir);
  if (issues.length > 0) throw new DataValidationError(issues);
  return dataset;
}

let cached: Promise<Dataset> | undefined;

/** Build-time accessor shared by all pages so the data is read and validated once per build. */
export function getDataset(): Promise<Dataset> {
  cached ??= loadDataset();
  return cached;
}
