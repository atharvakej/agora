import { Check, Download, Info, Link2, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { EventSummary } from '@/lib/data/summary';
import { withBase } from '@/lib/paths';
import { button, card, cx, field, link } from '@/lib/ui/styles';
import { buildSavedCalendar, SAVED_CALENDAR_FILE, shareListUrl } from '@/lib/watchlist/export';

interface Props {
  /** Saved events that are still listed, in the order they were saved. */
  events: readonly EventSummary[];
  /** Saved ids that no longer match a listed event. */
  staleCount: number;
  persistent: boolean;
  /** Absolute site root, for links inside the calendar file. */
  siteUrl: string;
  onRemoveStale: () => void;
  announce: (message: string) => void;
}

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`;

const notice =
  'flex gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/50 dark:text-amber-200';

function download(body: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([body], { type: 'text/calendar;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Export and backup actions for the saved view. */
export default function SavedToolbar({
  events,
  staleCount,
  persistent,
  siteUrl,
  onRemoveStale,
  announce,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [manualLink, setManualLink] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const manualRef = useRef<HTMLInputElement>(null);
  const hintId = useId();
  const manualId = useId();
  const count = events.length;

  const pageUrl =
    typeof window === 'undefined'
      ? siteUrl
      : `${window.location.origin}${window.location.pathname}`;
  const shareUrl = shareListUrl(
    pageUrl,
    events.map((event) => event.id),
  );

  useEffect(() => {
    if (!copied) return;
    const id = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(id);
  }, [copied]);

  useEffect(() => {
    manualRef.current?.focus();
    manualRef.current?.select();
  }, [manualLink]);

  const downloadCalendar = () => {
    download(buildSavedCalendar(events, { siteUrl, now: Date.now() }), SAVED_CALENDAR_FILE);
    announce(`Downloaded a calendar file with ${plural(count, 'event')}`);
  };

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setManualLink(null);
      setCopied(true);
      announce('Share link copied');
    } catch {
      setManualLink(shareUrl);
      announce('Could not copy the link automatically. It is selected below; copy it from there.');
    }
  };

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className={cx(card(), 'flex flex-col gap-3 p-4 outline-none sm:p-5')}
    >
      {count > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={button({ variant: 'secondary', size: 'sm' })}
            onClick={downloadCalendar}
          >
            <Download aria-hidden="true" className="size-4" />
            Download calendar (.ics)
          </button>
          <button
            type="button"
            className={button({ variant: 'secondary', size: 'sm' })}
            disabled={!shareUrl}
            aria-describedby={shareUrl ? undefined : hintId}
            onClick={copyLink}
          >
            {copied ? (
              <Check aria-hidden="true" className="size-4" />
            ) : (
              <Link2 aria-hidden="true" className="size-4" />
            )}
            {copied ? 'Link copied' : 'Copy share link'}
          </button>
        </div>
      )}

      {count > 0 && !shareUrl && (
        <p id={hintId} className="text-sm text-stone-600 dark:text-stone-400">
          This list is too long to share as a link. Download the calendar file instead.
        </p>
      )}

      {manualLink && (
        <div>
          <label htmlFor={manualId} className="text-sm text-stone-700 dark:text-stone-300">
            Share link
          </label>
          <input
            ref={manualRef}
            id={manualId}
            readOnly
            value={manualLink}
            className={cx(field, 'mt-1 h-9 w-full px-3 font-mono text-xs')}
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
      )}

      {staleCount > 0 && (
        <p className={cx(notice, 'flex-wrap items-center')}>
          <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
          <span>
            {staleCount === 1
              ? '1 saved event is no longer listed.'
              : `${staleCount} saved events are no longer listed.`}
          </span>
          <button
            type="button"
            className={cx(link, 'cursor-pointer')}
            onClick={() => {
              onRemoveStale();
              rootRef.current?.focus();
            }}
          >
            {staleCount === 1 ? 'Remove it' : 'Remove them'}
          </button>
        </p>
      )}

      {!persistent && (
        <p className={notice}>
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            This browser is not letting Agora store data right now, so changes to your saved events
            last only until you leave or reload this page.
          </span>
        </p>
      )}

      <p className="flex gap-2 text-sm text-pretty text-stone-600 dark:text-stone-400">
        <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>
          Saved in this browser only. Some browsers, such as Safari and private windows, may clear
          this data; download a calendar file or copy a share link as a backup. To get new deadlines
          automatically,{' '}
          <a href={withBase('subscribe/')} className={link}>
            subscribe to a calendar feed
          </a>
          .
        </span>
      </p>
    </div>
  );
}
