import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { getDataset } from '@/lib/data/load';
import { buildCalendar, feedEntries, ICS_CONTENT_TYPE, toCalendarSource } from '@/lib/ics';
import { absoluteUrl } from '@/lib/paths';
import { SITE } from '@/lib/site';

export const getStaticPaths = (async () => {
  const { disciplines } = await getDataset();
  return disciplines.map((discipline) => ({
    params: { discipline: discipline.id },
    props: { discipline },
  }));
}) satisfies GetStaticPaths;

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = async ({ props, site }) => {
  const { discipline } = props;
  const { events } = await getDataset();
  const siteUrl = absoluteUrl('', site);
  const now = Date.now();
  const sources = events.filter((e) => e.discipline === discipline.id).map(toCalendarSource);
  const body = buildCalendar({
    entries: feedEntries(sources, { siteUrl, now }),
    now,
    feed: {
      name: `${SITE.name}: ${discipline.name}`,
      description:
        `Upcoming ${discipline.name} conference dates and call-for-papers deadlines from ` +
        `${SITE.name} (${siteUrl}), updated daily.`,
    },
  });
  return new Response(body, { headers: { 'Content-Type': ICS_CONTENT_TYPE } });
};
