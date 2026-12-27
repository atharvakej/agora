import { XMLParser } from 'fast-xml-parser';
import type { AgoraEventInput } from '@/lib/schema';
import type { EventFormat, Region } from '@/lib/schema/enums';
import { countryForCity, regionForCountry } from '../geo';
import { isStopError } from '../http';
import {
  decodeEntities,
  eventSlug,
  inferEventType,
  inferFormat,
  parseHumanDate,
  parseHumanDateRange,
  slugify,
  stripTags,
} from '../normalize';
import type { IngestContext, NormalizeResult, SourceAdapter } from '../types';

/**
 * WikiCFP (http://www.wikicfp.com). Its crawler policy asks for at most one request every five
 * seconds (see /cfp/data.jsp), and its content is licensed CC BY-SA 3.0, so only factual fields
 * are imported and every event links back to its WikiCFP listing.
 */

/** WikiCFP category -> Agora discipline id. */
export const WIKICFP_CATEGORIES: Record<string, string> = {
  sociology: 'sociology',
};

export const feedUrl = (category: string) =>
  `http://www.wikicfp.com/cfp/rss?cat=${encodeURIComponent(category)}`;

export interface RssItem {
  title: string;
  link: string;
  description: string;
}

export interface WikiCfpPage {
  when?: string;
  where?: string;
  submissionDeadline?: string;
  abstractDeadline?: string;
  notification?: string;
  officialUrl?: string;
  categories: string[];
}

export interface WikiCfpRaw {
  category: string;
  discipline: string;
  item: RssItem;
  html: string;
}

const xmlParser = new XMLParser({ ignoreAttributes: true, isArray: (name) => name === 'item' });

export function parseRss(xml: string): RssItem[] {
  const doc = xmlParser.parse(xml) as {
    rss?: { channel?: { item?: Partial<Record<keyof RssItem, unknown>>[] } };
  };
  return (doc.rss?.channel?.item ?? [])
    .map((item) => ({
      title: decodeEntities(String(item.title ?? '')).trim(),
      link: decodeEntities(String(item.link ?? '')).trim(),
      description: decodeEntities(String(item.description ?? '')).trim(),
    }))
    .filter((item) => item.title && item.link);
}

/** Pulls the trailing "[where] [when]" pair out of an RSS description. */
export function parseRssDescription(description: string): { where?: string; when?: string } {
  const match = /\[([^\]]*)\]\s*\[([^\]]*)\]\s*$/.exec(description);
  return match ? { where: match[1]?.trim(), when: match[2]?.trim() } : {};
}

/** Reduces a listing URL to its stable form, keyed by event id only. */
export function canonicalEventUrl(link: string): string {
  const url = new URL(link);
  const eventId = url.searchParams.get('eventid');
  return eventId ? `http://www.wikicfp.com/cfp/servlet/event.showcfp?eventid=${eventId}` : link;
}

function dateFromCell(cellHtml: string): string | undefined {
  const machine = /property="v:startDate"\s+content="(\d{4}-\d{2}-\d{2})/.exec(cellHtml)?.[1];
  return machine ?? parseHumanDate(stripTags(cellHtml));
}

export function parseEventPage(html: string): WikiCfpPage {
  const page: WikiCfpPage = { categories: [] };
  const rows = html.matchAll(/<th>\s*([^<]+?)\s*<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/gi);
  for (const [, rawLabel = '', cell = ''] of rows) {
    const label = rawLabel.toLowerCase();
    if (label === 'when') page.when = stripTags(cell);
    else if (label === 'where') page.where = stripTags(cell);
    else if (label.startsWith('abstract')) page.abstractDeadline = dateFromCell(cell);
    else if (label === 'submission deadline') page.submissionDeadline = dateFromCell(cell);
    else if (label.startsWith('notification')) page.notification = dateFromCell(cell);
  }

  const link = /Link:\s*<a\s+href="([^"]+)"/i.exec(html)?.[1];
  if (link) page.officialUrl = decodeEntities(link).trim();

  const categoriesBlock = /<b>Categories<\/b>([\s\S]*?)<\/h5>/i.exec(html)?.[1] ?? '';
  page.categories = [...categoriesBlock.matchAll(/conference=([^"]+)"/g)]
    .map((m) =>
      decodeEntities(m[1] ?? '')
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean);
  return page;
}

export function parseWhere(where: string | undefined): {
  format: EventFormat;
  location: { city?: string; country?: string; region: Region };
  notes: string[];
} {
  if (!where || /^(n\/?a|tbd|tba|)$/i.test(where.trim())) {
    return {
      format: 'in-person',
      location: { region: 'global' },
      notes: ['Location not listed on WikiCFP; format assumed in person.'],
    };
  }

  const format = inferFormat(where) ?? 'in-person';
  if (format === 'online') return { format, location: { region: 'global' }, notes: [] };

  const cleaned = where
    .replace(/\(?\bhybrid\b\)?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const parts = cleaned
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  const last = parts.at(-1);
  const lastIsCountry = regionForCountry(last) !== undefined;
  const inferredCountry = !lastIsCountry ? countryForCity(last) : undefined;
  const country = lastIsCountry ? last : (inferredCountry ?? (parts.length > 1 ? last : undefined));
  const city = (
    parts.length > 1 && lastIsCountry
      ? parts.slice(0, -1)
      : lastIsCountry
        ? []
        : inferredCountry
          ? parts
          : parts.length > 1
            ? parts.slice(0, -1)
            : parts
  ).join(', ');
  const region = regionForCountry(country);

  return {
    format,
    location: { city: city || undefined, country, region: region ?? 'global' },
    notes: region ? [] : [`Could not map "${where}" to a region; set location.region.`],
  };
}

function splitTitle(rssTitle: string): { shortName?: string; title: string } {
  const separator = rssTitle.indexOf(' : ');
  if (separator === -1) return { title: rssTitle };
  const shortName = rssTitle.slice(0, separator).trim();
  const title = rssTitle.slice(separator + 3).trim();
  return { shortName: shortName || undefined, title: title || shortName };
}

export function normalizeWikiCfp(raw: WikiCfpRaw, today: string): NormalizeResult {
  const sourceUrl = canonicalEventUrl(raw.item.link);
  const skip = (reason: string): NormalizeResult => ({ ok: false, sourceUrl, reason });
  const page = parseEventPage(raw.html);
  const fromRss = parseRssDescription(raw.item.description);
  const notes: string[] = [];

  const dates = parseHumanDateRange(page.when ?? fromRss.when ?? '');
  if (!dates) return skip('no parseable event dates');
  if (dates.end < today) return skip('event has already ended');

  const withinEvent = (date: string | undefined, label: string) => {
    if (date && date > dates.end) {
      notes.push(`Dropped ${label} (${date}) because it falls after the event ends.`);
      return undefined;
    }
    return date;
  };
  const abstractDeadline = withinEvent(page.abstractDeadline, 'abstract deadline');
  const paperDeadline = withinEvent(page.submissionDeadline, 'submission deadline');
  const deadlines = [abstractDeadline, paperDeadline].filter((d): d is string => Boolean(d));
  if (deadlines.length > 0 && deadlines.every((d) => d < today)) {
    return skip('call for papers already closed');
  }

  const { shortName, title } = splitTitle(raw.item.title);
  const where = parseWhere(page.where ?? fromRss.where);
  notes.push(...where.notes);

  let websiteUrl = sourceUrl;
  let organizer = 'Unknown organizer';
  if (page.officialUrl && /^https?:\/\//i.test(page.officialUrl)) {
    websiteUrl = page.officialUrl;
    organizer = new URL(page.officialUrl).hostname.replace(/^www\./, '');
    notes.push('Organizer is a placeholder taken from the website domain.');
  } else {
    notes.push('No official link on WikiCFP; websiteUrl points at the WikiCFP listing.');
  }
  if (deadlines.length === 0) notes.push('No submission deadline listed on WikiCFP.');

  const event: AgoraEventInput = {
    id: eventSlug(shortName ?? title, dates.start.slice(0, 4)),
    title,
    shortName,
    organizer,
    discipline: raw.discipline,
    subfields: [],
    eventType: inferEventType(title),
    format: where.format,
    location: where.location,
    dates,
    cfp:
      deadlines.length > 0
        ? {
            abstractDeadline,
            paperDeadline,
            notification: page.notification,
            url: sourceUrl,
          }
        : undefined,
    websiteUrl,
    tags: page.categories
      .filter((category) => category !== raw.category)
      .map((category) => slugify(category))
      .filter(Boolean),
    provenance: { status: 'auto-discovered', source: 'wikicfp', sourceUrl, lastVerifiedAt: today },
  };

  return { ok: true, candidate: { event, sourceUrl, notes } };
}

export const wikicfpAdapter: SourceAdapter<WikiCfpRaw> = {
  id: 'wikicfp',
  name: 'WikiCFP',

  async fetchRaw(ctx: IngestContext) {
    const raws: WikiCfpRaw[] = [];
    try {
      for (const [category, discipline] of Object.entries(WIKICFP_CATEGORIES)) {
        const items = parseRss(await ctx.fetchText(feedUrl(category)));
        ctx.log(`wikicfp: ${items.length} items in the "${category}" feed`);
        for (const item of items) {
          if (raws.length >= ctx.maxItems) break;
          const sourceUrl = canonicalEventUrl(item.link);
          if (ctx.isKnownSource(sourceUrl)) continue;
          const rssDates = parseHumanDateRange(parseRssDescription(item.description).when ?? '');
          if (rssDates && rssDates.end < ctx.today) continue;
          try {
            raws.push({ category, discipline, item, html: await ctx.fetchText(sourceUrl) });
          } catch (error) {
            if (isStopError(error)) throw error;
            ctx.log(`wikicfp: skipped ${sourceUrl}: ${(error as Error).message}`);
          }
        }
      }
    } catch (error) {
      if (isStopError(error)) return { items: raws, stopped: error.message };
      throw error;
    }
    return { items: raws };
  },

  normalize(raw, ctx) {
    return normalizeWikiCfp(raw, ctx.today);
  },
};
