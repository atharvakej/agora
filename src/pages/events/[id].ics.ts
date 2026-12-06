import type { APIRoute, GetStaticPaths, InferGetStaticPropsType } from 'astro';
import { getDataset } from '@/lib/data/load';
import { buildCalendar, eventToEntries, ICS_CONTENT_TYPE, toCalendarSource } from '@/lib/ics';
import { absoluteUrl } from '@/lib/paths';

export const getStaticPaths = (async () => {
  const { events } = await getDataset();
  return events.map((event) => ({ params: { id: event.id }, props: { event } }));
}) satisfies GetStaticPaths;

type Props = InferGetStaticPropsType<typeof getStaticPaths>;

export const GET: APIRoute<Props> = ({ props, site }) => {
  const entries = eventToEntries(toCalendarSource(props.event), {
    siteUrl: absoluteUrl('', site),
  });
  return new Response(buildCalendar({ entries, now: Date.now() }), {
    headers: { 'Content-Type': ICS_CONTENT_TYPE },
  });
};
