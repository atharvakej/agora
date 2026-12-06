import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';
import { HttpUrlSchema } from '@/lib/schema';

const IgnoreFileSchema = z.strictObject({
  ignore: z
    .array(z.strictObject({ url: HttpUrlSchema, reason: z.string().optional() }))
    .nullable()
    .default([]),
});

export const ignoreFilePath = (dataDir: string) => path.join(dataDir, 'ingest', 'ignore.yaml');

/** URLs (source listings or official websites) that ingestion must never propose again. */
export async function readIgnoredUrls(dataDir: string): Promise<string[]> {
  let raw: string;
  try {
    raw = await readFile(ignoreFilePath(dataDir), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const parsed = IgnoreFileSchema.parse(parse(raw) ?? {});
  return (parsed.ignore ?? []).map((entry) => entry.url);
}
