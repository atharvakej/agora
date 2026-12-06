import type { AgoraEventInput } from '@/lib/schema';

export interface IngestContext {
  /** Today's date (UTC) as YYYY-MM-DD, used for provenance and to skip past events. */
  today: string;
  /** Upper bound on listings a source may fetch in one run. */
  maxItems: number;
  /** Upper bound on HTTP requests a source may send in one run, redirects and retries included. */
  maxRequests: number;
  /** Throws `RateLimitedError` on HTTP 429 and `BudgetExceededError` past `maxRequests`. */
  fetchText(url: string): Promise<string>;
  /** True when a source URL is already in the dataset or on the ignore list. */
  isKnownSource(url: string): boolean;
  log(message: string): void;
}

export interface CandidateEvent {
  event: AgoraEventInput;
  /** Canonical URL of the listing at the source; stored as provenance.sourceUrl. */
  sourceUrl: string;
  /** Things a reviewer should double-check, surfaced in the pull request body. */
  notes: string[];
}

export type NormalizeResult =
  { ok: true; candidate: CandidateEvent } | { ok: false; sourceUrl: string; reason: string };

export interface FetchResult<Raw> {
  items: Raw[];
  /** Set when the source stopped early (rate limit or request budget); `items` is partial. */
  stopped?: string;
}

export interface SourceAdapter<Raw = unknown> {
  id: string;
  name: string;
  /**
   * Fetches raw listings, skipping ones the context already knows to save requests. On a rate
   * limit or an exhausted budget it returns what it has with `stopped` set instead of throwing.
   */
  fetchRaw(ctx: IngestContext): Promise<FetchResult<Raw>>;
  /** Maps one raw listing to an event, or explains why it was skipped. Must be pure. */
  normalize(raw: Raw, ctx: IngestContext): NormalizeResult;
}
