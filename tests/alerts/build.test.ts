import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { runBuildAlerts } from '../../scripts/alerts/build';
import { createTempDataDir, makeEvent, type TempDataDir } from '../helpers/data-dir';

let tempDir: TempDataDir | undefined;

afterEach(async () => {
  await tempDir?.cleanup();
  tempDir = undefined;
});

describe('runBuildAlerts CLI', () => {
  it('writes subject.txt, body.html, body.txt, and to.txt when deadlines are due', async () => {
    tempDir = await createTempDataDir();
    await tempDir.writeEvent(
      'sociology/2027/test-conf-2027.yaml',
      makeEvent({
        dates: { start: '2027-03-01', end: '2027-03-02' },
        cfp: { abstractDeadline: '2026-12-18', timezone: 'AoE' },
      }),
    );

    const outDir = path.join(tempDir.dir, 'out');
    const result = await runBuildAlerts({
      outDir,
      now: Date.parse('2026-12-14T08:00:00Z'),
      to: 'test-alerts@googlegroups.com',
      dataDir: tempDir.dir,
    });

    expect(result.sent).toBe(true);
    expect(result.subject).toBe('Agora: 1 call close by Dec 20');
    expect((await readdir(outDir)).sort()).toEqual([
      'body.html',
      'body.txt',
      'subject.txt',
      'to.txt',
    ]);
    expect((await readFile(path.join(outDir, 'to.txt'), 'utf8')).trim()).toBe(
      'test-alerts@googlegroups.com',
    );
    expect(await readFile(path.join(outDir, 'body.html'), 'utf8')).toContain(
      'test-alerts+unsubscribe@googlegroups.com',
    );
  });

  it('writes nothing when no deadlines fall in the 30-day window', async () => {
    tempDir = await createTempDataDir();
    await tempDir.writeEvent(
      'sociology/2027/test-conf-2027.yaml',
      makeEvent({
        dates: { start: '2027-06-01', end: '2027-06-02' },
        cfp: { abstractDeadline: '2027-05-01', timezone: 'AoE' },
      }),
    );

    const outDir = path.join(tempDir.dir, 'out-empty');
    const result = await runBuildAlerts({
      outDir,
      now: Date.parse('2026-12-14T08:00:00Z'),
      to: 'test-alerts@googlegroups.com',
      dataDir: tempDir.dir,
    });

    expect(result).toEqual({ sent: false });
    await expect(readdir(outDir)).rejects.toThrow();
  });
});
