export const USER_AGENT = 'AgoraBot/0.1 (+https://github.com/atharvakej/agora)';

export const DEFAULT_MAX_REQUESTS = 40;

export class RateLimitedError extends Error {
  constructor(url: string, retryAfter?: string | null) {
    super(
      `GET ${url} was rate limited (HTTP 429)${retryAfter ? `; Retry-After: ${retryAfter}` : ''}`,
    );
    this.name = 'RateLimitedError';
  }
}

export class BudgetExceededError extends Error {
  constructor(max: number) {
    super(`request budget of ${max} exhausted`);
    this.name = 'BudgetExceededError';
  }
}

class RedirectError extends Error {}

/** Errors that mean a source must stop and return what it already has. */
export const isStopError = (error: unknown): error is RateLimitedError | BudgetExceededError =>
  error instanceof RateLimitedError || error instanceof BudgetExceededError;

/** Caps the HTTP requests (redirect hops and retries included) one source may send per run. */
export class RequestBudget {
  #used = 0;

  constructor(readonly max: number = DEFAULT_MAX_REQUESTS) {}

  get used(): number {
    return this.#used;
  }

  spend(): void {
    if (this.#used >= this.max) throw new BudgetExceededError(this.max);
    this.#used++;
  }
}

export interface FetchOptions {
  budget?: RequestBudget;
}

export type FetchText = (url: string, options?: FetchOptions) => Promise<string>;

export interface PoliteFetcherOptions {
  userAgent?: string;
  /** Minimum gap between two requests to the same host. */
  minIntervalMs?: number;
  timeoutMs?: number;
  retries?: number;
  maxRedirects?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * A text fetcher that rate-limits per host (every redirect hop included), follows redirects
 * itself so it can keep a per-host cookie jar, times out, and retries server errors. HTTP 429
 * throws `RateLimitedError` at once instead of retrying.
 */
export function createPoliteFetcher(options: PoliteFetcherOptions = {}): FetchText {
  const {
    userAgent = USER_AGENT,
    minIntervalMs = 5000,
    timeoutMs = 20_000,
    retries = 2,
    maxRedirects = 5,
    fetchImpl = fetch,
    sleep = defaultSleep,
    now = Date.now,
  } = options;
  const lastRequestAt = new Map<string, number>();
  const cookieJars = new Map<string, Map<string, string>>();

  async function waitForTurn(host: string) {
    const last = lastRequestAt.get(host);
    if (last !== undefined) {
      const wait = last + minIntervalMs - now();
      if (wait > 0) await sleep(wait);
    }
    lastRequestAt.set(host, now());
  }

  function storeCookies(host: string, response: Response) {
    const jar = cookieJars.get(host) ?? new Map<string, string>();
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(';', 1)[0] ?? '';
      const separator = pair.indexOf('=');
      if (separator <= 0) continue;
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      if (value) jar.set(name, value);
      else jar.delete(name);
    }
    if (jar.size > 0) cookieJars.set(host, jar);
  }

  async function request(url: string, budget: RequestBudget | undefined): Promise<Response> {
    const host = new URL(url).host;
    budget?.spend();
    await waitForTurn(host);
    const headers: Record<string, string> = {
      'User-Agent': userAgent,
      Accept: 'text/html,application/xml;q=0.9,*/*;q=0.8',
    };
    const jar = cookieJars.get(host);
    if (jar) headers.Cookie = [...jar].map(([name, value]) => `${name}=${value}`).join('; ');
    const response = await fetchImpl(url, {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    storeCookies(host, response);
    return response;
  }

  async function follow(url: string, budget: RequestBudget | undefined): Promise<Response> {
    let current = url;
    for (let hop = 0; ; hop++) {
      const response = await request(current, budget);
      if (!REDIRECT_STATUSES.has(response.status)) return response;
      await response.body?.cancel();
      const location = response.headers.get('Location');
      if (!location) throw new RedirectError(`GET ${current} redirected without a Location`);
      if (hop >= maxRedirects) {
        throw new RedirectError(`GET ${url} redirected more than ${maxRedirects} times`);
      }
      current = new URL(location, current).href;
    }
  }

  return async function fetchText(url: string, { budget }: FetchOptions = {}): Promise<string> {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const response = await follow(url, budget);
        if (response.ok) return await response.text();
        if (response.status === 429) {
          throw new RateLimitedError(url, response.headers.get('Retry-After'));
        }
        lastError = new Error(`GET ${url} failed with HTTP ${response.status}`);
        if (response.status < 500) break;
      } catch (error) {
        if (isStopError(error) || error instanceof RedirectError) throw error;
        lastError = error;
      }
      if (attempt < retries) await sleep(minIntervalMs * (attempt + 1));
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  };
}
