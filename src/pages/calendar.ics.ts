import type { APIRoute } from 'astro';
import { getDataset } from '@/lib/data/load';
import { buildCalendar, feedEntries, ICS_CONTENT_TYPE, toCalendarSource } from '@/lib/ics';
import { absoluteUrl } from '@/lib/paths';
import { SITE } from '@/lib/site';

export const GET: APIRoute = async ({ site }) => {
  const { events } = await getDataset();
  const siteUrl = absoluteUrl('', site);
  const now = Date.now();
  const body = buildCalendar({
    entries: feedEntries(events.map(toCalendarSource), { siteUrl, now }),
    now,
    feed: {
      name: `${SITE.name}: all events`,
      description:
        `Upcoming conference dates and call-for-papers deadlines from ${SITE.name} ` +
        `(${siteUrl}), updated daily.`,
    },
  });
  return new Response(body, { headers: { 'Content-Type': ICS_CONTENT_TYPE } });
};
