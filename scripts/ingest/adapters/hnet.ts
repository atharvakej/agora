import { contains, load, type Cheerio, type CheerioAPI } from 'cheerio';
import type { AgoraEventInput } from '@/lib/schema';
import type { EventFormat, EventType, Region } from '@/lib/schema/enums';
import { DAY_MS, utcDateString } from '@/lib/time/deadline';
import { AOE } from '@/lib/time/zones';
import { countryForCity, isUsState, regionForCountry } from '../geo';
import { isStopError } from '../http';
import { eventSlug, findDates, inferEventType, slugify, stripCfpPhrases } from '../normalize';
import type { IngestContext, NormalizeResult, SourceAdapter } from '../types';

/**
 * H-Net H-Announce (https://networks.h-net.org/h-announce). Its robots.txt allows crawling with
 * `Crawl-delay: 5` (met by the fetcher's five-second per-host interval) and disallows /search/;
 * /more/ paths rate-limit aggressively, so only the group listing and post pages are fetched.
 * Posts are licensed CC BY-NC-ND 4.0, so only facts are imported (never post text) and every
 * event links back to its post.
 */

export const HNET_ORIGIN = 'https://networks.h-net.org';
/** H-Net answers `?page=0` with HTTP 429 but serves the canonical URL, so page 0 uses the latter. */
export const listingUrl = (page: number) =>
  `${HNET_ORIGIN}/group/73374/all-content${page > 0 ? `?page=${page}` : ''}`;
export const nodeUrl = (nodeId: string) => `${HNET_ORIGIN}/node/${nodeId}`;

export const MAX_PAGES = 20;
export const MAX_AGE_DAYS = 14;
const SUBJECT = 'sociology';
const DISCIPLINE = 'sociology';
const CALL_FOR_PAPERS = 'call for papers';
const EVENT_POST_TYPES = new Set([CALL_FOR_PAPERS, 'conference', 'workshop', 'symposium']);

interface DateRange {
  start: string;
  end: string;
}

export interface HNetAnnouncement {
  title: string;
  /** Posted date from `span.date-line` (MM/DD/YYYY), as YYYY-MM-DD. */
  posted?: string;
  /** "Call for Papers", "Conference", and so on, from `.date-title` or the announcement type. */
  type?: string;
  subjects: string[];
  /** The related-date field; H-Net stores noon UTC, so the first 10 characters are the date. */
  relatedDates?: DateRange;
  /** Address lines split on commas; the last one is the country. */
  address: string[];
  /** Body text with one line per paragraph, list item, or line break. */
  body: string;
  /** The announcement's URL field. */
  link?: string;
}

export interface HNetPost extends HNetAnnouncement {
  posted: string;
  nodeId: string;
  /** The post URL as linked from the listing. */
  url: string;
  /** `/node/<id>`, which stays stable if the slug changes; stored as provenance.sourceUrl. */
  sourceUrl: string;
}

export interface HNetRaw {
  post: HNetPost;
  /** The post page; absent when the listing alone ruled the post out. */
  html?: string;
}

// cheerio does not re-export domhandler's node type.
type Selection = Cheerio<Parameters<typeof contains>[0]>;

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

const addDays = (date: string, days: number) =>
  utcDateString(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS);

const daysBetween = (start: string, end: string) => (Date.parse(end) - Date.parse(start)) / DAY_MS;

function parsePostedDate(text: string): string | undefined {
  const match = /(\d{2})\/(\d{2})\/(\d{4})/.exec(text);
  return match ? `${match[3]}-${match[1]}-${match[2]}` : undefined;
}

export function nodeIdFromUrl(url: string): string | undefined {
  return new URL(url, HNET_ORIGIN).pathname.split('/').findLast((part) => /^\d+$/.test(part));
}

function readBody(body: Selection): string {
  const copy = body.clone();
  copy.find('br').replaceWith('\n');
  copy.find('p, li, div, h1, h2, h3, h4, h5, h6, tr').after('\n');
  return copy.text().split('\n').map(clean).filter(Boolean).join('\n');
}

function readAnnouncement($: CheerioAPI, article: Selection): HNetAnnouncement {
  const field = (name: string) => article.find(`.field--name-field-${name}`).first();
  const [start, end = start] = field('related-date')
    .find('time[datetime]')
    .toArray()
    .map((time) => ($(time).attr('datetime') ?? '').slice(0, 10))
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date));
  const type =
    clean(article.find('.date-title').first().text()) ||
    clean(field('announcement-type').find('.field__item').first().text());
  return {
    title: clean(article.find('.content-item__header-title').first().text()),
    posted: parsePostedDate(article.find('.date-line').first().text()),
    type: type || undefined,
    subjects: field('subject-fields')
      .find('.field__item')
      .toArray()
      .map((item) => clean($(item).text()))
      .filter(Boolean),
    relatedDates: start && end && start <= end ? { start, end } : undefined,
    address: field('announcement-location')
      .find('.address')
      .first()
      .text()
      .split(/[,\n]/)
      .map(clean)
      .filter(Boolean),
    body: readBody(article.find('.field--name-body').first()),
    link: field('announcement-url').find('a[href]').first().attr('href')?.trim() || undefined,
  };
}

/** Reads the posts on one listing page. Throws when the page has none (markup drift). */
export function parseListing(html: string): HNetPost[] {
  const $ = load(html);
  const rows = $('.views-row');
  if (rows.length === 0) {
    throw new Error('H-Net listing page has no .views-row posts; the markup may have changed');
  }
  const posts: HNetPost[] = [];
  rows.each((_, row) => {
    const article = $(row).find('article').first();
    const href = article.find('.content-item__header-title a[href]').first().attr('href');
    const url = href ? new URL(href, HNET_ORIGIN).href : undefined;
    const nodeId = url ? nodeIdFromUrl(url) : undefined;
    const announcement = readAnnouncement($, article);
    if (!url || !nodeId || !announcement.posted) return;
    posts.push({
      ...announcement,
      posted: announcement.posted,
      nodeId,
      url,
      sourceUrl: nodeUrl(nodeId),
    });
  });
  if (posts.length === 0) {
    throw new Error(
      'H-Net listing posts have no links or posted dates; the markup may have changed',
    );
  }
  return posts;
}

/** Reads the announcement on a post page, or undefined if there is none. */
export function parsePostPage(html: string): HNetAnnouncement | undefined {
  const $ = load(html);
  const article = $('article.node--type-announcement').first();
  return article.length > 0 ? readAnnouncement($, article) : undefined;
}

/** A Sociology post whose type is a call for papers or an event. */
export function isCandidatePost(post: HNetAnnouncement): boolean {
  const type = post.type?.toLowerCase();
  return (
    post.subjects.some((subject) => subject.toLowerCase() === SUBJECT) &&
    type !== undefined &&
    EVENT_POST_TYPES.has(type)
  );
}

const NON_CONFERENCE_CALL =
  /\b(?:special (?:issues?|sections?)|themed sections?|call for articles|journals?|edited (?:volumes?|collections?)|book chapters?|chapter proposals?|monographs?)\b/i;

const EVENT_TITLE_WORD = /\b(?:conference|workshop|symposium|colloquium)\b/i;

/** The phrase that marks text as a publication call rather than an event, if any. */
export const nonConferenceCall = (text: string) => NON_CONFERENCE_CALL.exec(text)?.[0];

export type RelatedDateReading =
  | { kind: 'event'; dates: DateRange }
  | { kind: 'window'; window: DateRange; deadline?: string }
  | { kind: 'none' };

/**
 * Events use the related date as their dates. On calls it may instead be the submission window:
 * a range longer than 14 days that starts no later than a week after the posting and ends on or
 * after it. A single date equal to the posted date is a placeholder, not a deadline.
 */
export function readRelatedDates(
  type: string,
  range: DateRange | undefined,
  posted: string,
): RelatedDateReading {
  if (!range) return { kind: 'none' };
  if (type.toLowerCase() !== CALL_FOR_PAPERS) return { kind: 'event', dates: range };
  if (range.start === posted && range.end === posted) return { kind: 'window', window: range };
  const isWindow =
    daysBetween(range.start, range.end) > 14 &&
    range.start <= addDays(posted, 7) &&
    range.end >= posted;
  return isWindow
    ? { kind: 'window', window: range, deadline: range.end }
    : { kind: 'event', dates: range };
}

export function splitSentences(text: string): string[] {
  return text
    .split('\n')
    .flatMap((line) => line.split(/(?<=[.!?])\s+(?=[A-Z("'])/))
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

const DEADLINE_KEYWORD =
  /\b(?:deadline|due(?!\s+to\b)|submit by|submissions? by|no later than)\b/gi;
const DEADLINE_REACH = 80;
const NOT_ABOUT_SUBMISSIONS = /\b(?:regist\w*|payments?|fees?|notif\w*)\b/i;
const ABSTRACT_WORDS = /\b(?:abstracts?|proposals?|panels?)\b/i;

const keywordEnds = (sentence: string) =>
  [...sentence.matchAll(DEADLINE_KEYWORD)].map((match) => match.index + match[0].length);

const isNearKeyword = (index: number, ends: number[]) =>
  ends.some((end) => index >= end && index - end <= DEADLINE_REACH);

export interface BodyDeadlines {
  abstractDeadline?: string;
  paperDeadline?: string;
}

/**
 * Deadlines written in the post: a date in the same sentence, starting at most 80 characters
 * after a deadline keyword, in a sentence that is not about registration, payment, or
 * notification. Dates before `notBefore` (the posted date) are earlier, superseded deadlines.
 */
export function findBodyDeadlines(body: string, notBefore: string): BodyDeadlines {
  const deadlines: BodyDeadlines = {};
  for (const sentence of splitSentences(body)) {
    if (NOT_ABOUT_SUBMISSIONS.test(sentence)) continue;
    const ends = keywordEnds(sentence);
    const date = findDates(sentence).find(
      (mention) => mention.end >= notBefore && isNearKeyword(mention.index, ends),
    );
    if (!date) continue;
    const key = ABSTRACT_WORDS.test(sentence) ? 'abstractDeadline' : 'paperDeadline';
    deadlines[key] ??= date.end;
  }
  return deadlines;
}

const EVENT_CUE =
  /\b(?:held|takes? place|taking place|scheduled|hosted|convenes?|conference|congress|workshop|symposium|colloquium|forum|meeting|summit|dates?)\b/i;

/** Event dates written in the post: the first date in an event sentence that is not a deadline. */
export function findBodyEventDates(body: string, notBefore: string): DateRange | undefined {
  for (const sentence of splitSentences(body)) {
    if (NOT_ABOUT_SUBMISSIONS.test(sentence) || !EVENT_CUE.test(sentence)) continue;
    const ends = keywordEnds(sentence);
    const date = findDates(sentence).find(
      (mention) => mention.start >= notBefore && !isNearKeyword(mention.index, ends),
    );
    if (date) return { start: date.start, end: date.end };
  }
  return undefined;
}

export function readLocation(
  address: string[],
): { location: { city?: string; country: string; region: Region }; notes: string[] } | undefined {
  const parts = address.filter((part) => !/^\d[\d\s-]*$/.test(part));
  let country = parts.at(-1);
  if (!country) return undefined;
  const rest = parts.slice(0, -1);
  const state = rest.at(-1);
  if (state && isUsState(state)) rest.pop();
  if (rest.length === 0 && !regionForCountry(country) && isUsState(country)) {
    country = 'United States';
  } else if (rest.length === 0 && !regionForCountry(country)) {
    const inferredCountry = countryForCity(country);
    if (inferredCountry) {
      rest.push(country);
      country = inferredCountry;
    }
  }
  const region = regionForCountry(country);
  return {
    location: { city: rest.join(', ') || undefined, country, region: region ?? 'global' },
    notes: region ? [] : [`Could not map "${parts.join(', ')}" to a region; set location.region.`],
  };
}

const HYBRID = /\bhybrid\b|\b(?:and|or) online\b/i;
const ONLINE_EVENT =
  /\b(?:(?:fully|entirely|exclusively|held|takes? place|taking place|hosted)\s+(?:online|virtually)|online[- ](?:conference|event|workshop|symposium|meeting|format|only)|virtual (?:conference|event|workshop|symposium|meeting)|(?:via|on) zoom)\b/i;

/** Online needs no physical address; hybrid needs one plus "hybrid", "and online", or "or online". */
export function inferHNetFormat(hasAddress: boolean, body: string): EventFormat {
  if (!hasAddress) return ONLINE_EVENT.test(body) ? 'online' : 'in-person';
  return HYBRID.test(body) ? 'hybrid' : 'in-person';
}

const URL_SHORTENERS = new Set([
  'bit.ly',
  'buff.ly',
  'cutt.ly',
  'goo.gl',
  'is.gd',
  'lnkd.in',
  'ow.ly',
  'rb.gy',
  'shorturl.at',
  't.co',
  't.ly',
  'tiny.cc',
  'tinyurl.com',
]);

function eventTypeFor(postType: string, title: string): EventType {
  if (postType === 'workshop' || postType === 'symposium') return postType;
  return inferEventType(title);
}

export function normalizeHNet(raw: HNetRaw, today: string): NormalizeResult {
  const { post } = raw;
  const { sourceUrl, posted } = post;
  const skip = (reason: string): NormalizeResult => ({ ok: false, sourceUrl, reason });
  if (!isCandidatePost(post)) return skip('not a Sociology event or call for papers');
  const excluded = nonConferenceCall(post.title);
  if (excluded) return skip(`title mentions a non-conference call ("${excluded}")`);
  const page = raw.html === undefined ? undefined : parsePostPage(raw.html);
  if (!page) return skip('no announcement found on the H-Net post page');

  const title = stripCfpPhrases(page.title || post.title);
  const type = (page.type ?? post.type ?? '').toLowerCase();
  const body = page.body;
  if (!EVENT_TITLE_WORD.test(post.title) && !EVENT_TITLE_WORD.test(title)) {
    const bodyExcluded = nonConferenceCall(body);
    if (bodyExcluded) return skip(`body mentions a non-conference call ("${bodyExcluded}")`);
  }
  const notes: string[] = [];
  if (type === CALL_FOR_PAPERS) {
    notes.push('H-Net dates on calls are ambiguous; check the event dates and deadline.');
  }

  const reading = readRelatedDates(type, page.relatedDates ?? post.relatedDates, posted);
  let dates: DateRange | undefined;
  let windowDeadline: string | undefined;
  if (reading.kind === 'event') {
    dates = reading.dates;
  } else {
    if (reading.kind === 'window') {
      windowDeadline = reading.deadline;
      notes.push(
        windowDeadline
          ? `Read the H-Net date range (${reading.window.start} to ${reading.window.end}) as the submission window.`
          : 'The H-Net date equals the posting date, so it was treated as a placeholder.',
      );
    }
    dates = findBodyEventDates(body, windowDeadline ?? posted);
    if (!dates) {
      return skip(
        reading.kind === 'window'
          ? 'H-Net dates are a submission window and the post gives no event dates'
          : 'no event dates on H-Net or in the post',
      );
    }
    notes.push('Event dates come from the post text.');
  }
  const eventEnd = dates.end;
  if (eventEnd < today) return skip('event has already ended');

  const fromBody = findBodyDeadlines(body, posted);
  const hasBodyDeadline = Boolean(fromBody.abstractDeadline ?? fromBody.paperDeadline);
  const withinEvent = (date: string | undefined, label: string) => {
    if (date && date > eventEnd) {
      notes.push(`Dropped ${label} (${date}) because it falls after the event ends.`);
      return undefined;
    }
    return date;
  };
  const abstractDeadline = withinEvent(fromBody.abstractDeadline, 'abstract deadline');
  const paperDeadline = withinEvent(
    hasBodyDeadline ? fromBody.paperDeadline : windowDeadline,
    'submission deadline',
  );
  const deadlines = [abstractDeadline, paperDeadline].filter((d): d is string => Boolean(d));
  if (deadlines.length > 0 && deadlines.every((d) => d < today)) {
    return skip('call for papers already closed');
  }
  if (type === CALL_FOR_PAPERS && deadlines.length === 0) {
    notes.push('No submission deadline found in the H-Net post.');
  }

  const where = readLocation(page.address.length > 0 ? page.address : post.address);
  const format = inferHNetFormat(where !== undefined, body);
  if (where) notes.push(...where.notes);
  if (format !== 'in-person') notes.push(`Format set to ${format} from the post text.`);
  else if (!where) notes.push('No location on H-Net; format assumed in person.');

  let websiteUrl = sourceUrl;
  let organizer = 'Unknown organizer';
  const link = page.link;
  if (link && /^https?:\/\//i.test(link) && URL.canParse(link)) {
    websiteUrl = link;
    const host = new URL(link).hostname.replace(/^www\./, '');
    if (URL_SHORTENERS.has(host)) {
      notes.push(`Website is a ${host} short link; replace it with the official URL.`);
    } else {
      organizer = host;
      notes.push('Organizer is a placeholder taken from the website domain.');
    }
  } else {
    notes.push('No website on H-Net; websiteUrl points at the H-Net post.');
  }

  const subjects = page.subjects.length > 0 ? page.subjects : post.subjects;
  const event: AgoraEventInput = {
    id: eventSlug(title, dates.start.slice(0, 4)),
    title,
    organizer,
    discipline: DISCIPLINE,
    subfields: [],
    eventType: eventTypeFor(type, title),
    format,
    location: where?.location ?? { region: 'global' },
    dates,
    cfp:
      deadlines.length > 0
        ? { abstractDeadline, paperDeadline, timezone: AOE, url: sourceUrl }
        : undefined,
    websiteUrl,
    tags: subjects
      .filter((subject) => subject.toLowerCase() !== SUBJECT)
      .map((subject) => slugify(subject))
      .filter(Boolean),
    provenance: { status: 'auto-discovered', source: 'hnet', sourceUrl, lastVerifiedAt: today },
  };

  return { ok: true, candidate: { event, sourceUrl, notes } };
}

export const hnetAdapter: SourceAdapter<HNetRaw> = {
  id: 'hnet',
  name: 'H-Net H-Announce',

  async fetchRaw(ctx: IngestContext) {
    const items: HNetRaw[] = [];
    const cutoff = addDays(ctx.today, -MAX_AGE_DAYS);
    let fetched = 0;
    try {
      for (let page = 0; page < MAX_PAGES && fetched < ctx.maxItems; page++) {
        const posts = parseListing(await ctx.fetchText(listingUrl(page)));
        const recent = posts.filter((post) => post.posted >= cutoff);
        const candidates = recent.filter(isCandidatePost);
        ctx.log(
          `hnet: page ${page}: ${posts.length} posts, ${recent.length} from the last ` +
            `${MAX_AGE_DAYS} days, ${candidates.length} Sociology events or calls`,
        );
        for (const post of candidates) {
          if (fetched >= ctx.maxItems) break;
          if (ctx.isKnownSource(post.sourceUrl)) continue;
          if (nonConferenceCall(post.title)) {
            items.push({ post });
            continue;
          }
          try {
            items.push({ post, html: await ctx.fetchText(post.url) });
            fetched++;
          } catch (error) {
            if (isStopError(error)) throw error;
            ctx.log(`hnet: skipped ${post.sourceUrl}: ${(error as Error).message}`);
          }
        }
        if (recent.length === 0) break;
      }
    } catch (error) {
      if (isStopError(error)) return { items, stopped: error.message };
      throw error;
    }
    return { items };
  },

  normalize(raw, ctx) {
    return normalizeHNet(raw, ctx.today);
  },
};
