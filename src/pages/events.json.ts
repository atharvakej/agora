import type { APIRoute } from 'astro';
import { getDataset } from '@/lib/data/load';
import { LICENSES } from '@/lib/site';

export const GET: APIRoute = async () => {
  const { events, disciplines } = await getDataset();
  const sorted = [...events].sort(
    (a, b) => a.dates.start.localeCompare(b.dates.start) || a.id.localeCompare(b.id),
  );
  const body = {
    generatedAt: new Date().toISOString(),
    license: LICENSES.data,
    count: sorted.length,
    disciplines,
    events: sorted,
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
