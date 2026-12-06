import type { APIContext } from 'astro';
import { describe, expect, it } from 'vitest';
import { loadDataset } from '@/lib/data/load';
import { GET as getFullFeed } from '@/pages/calendar.ics';
import * as disciplineFeed from '@/pages/calendar/[discipline].ics';
import * as eventFile from '@/pages/events/[id].ics';
import { contentLines, eventBlocks, parseCalendar } from './helpers';

const site = new URL('https://atharvakej.github.io');
const context = <Props extends Record<string, unknown>>(props: Props) =>
  ({ site, props }) as unknown as APIContext<Props>;
const { events, disciplines } = await loadDataset();

async function body(response: Response | Promise<Response>): Promise<string> {
  const resolved = await response;
  expect(resolved.headers.get('Content-Type')).toBe('text/calendar; charset=utf-8');
  return resolved.text();
}

describe('calendar routes', () => {
  it('serves one file per event without feed headers', async () => {
    const paths = await eventFile.getStaticPaths();
    expect(paths.map((p) => p.params.id).sort()).toEqual(events.map((e) => e.id).sort());
    const asa = paths.find((p) => p.params.id === 'asa-2027');
    if (!asa) throw new Error('missing asa-2027');
    const ics = await body(eventFile.GET(context(asa.props)));
    expect(eventBlocks(ics)).toHaveLength(2);
    expect(ics).not.toContain('X-WR-CALNAME');
  });

  it('serves the full feed with feed headers', async () => {
    const ics = await body(getFullFeed(context({})));
    expect(contentLines(ics)).toContain('X-WR-CALNAME:Agora: all events');
    expect(parseCalendar(ics).name).toBe('vcalendar');
  });

  it('serves one feed per discipline, valid even when empty', async () => {
    const paths = await disciplineFeed.getStaticPaths();
    expect(paths.map((p) => p.params.discipline)).toEqual(disciplines.map((d) => d.id));
    const empty = { id: 'history', name: 'History', subfields: [] };
    const ics = await body(disciplineFeed.GET(context({ discipline: empty })));
    expect(contentLines(ics)).toContain('X-WR-CALNAME:Agora: History');
    expect(parseCalendar(ics).getAllSubcomponents('vevent')).toEqual([]);
  });
});
