export const USER_AGENT = 'AgoraBot/0.1 (+https://github.com/atharvakej/agora)';

export interface PoliteFetcherOptions {
  userAgent?: string;
  /** Minimum gap between two requests to the same host. */
  minIntervalMs?: number;
  timeoutMs?: number;
  retries?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

export type FetchText = (url: string) => Promise<string>;

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A text fetcher that rate-limits per host, times out, and retries transient failures. */
export function createPoliteFetcher(options: PoliteFetcherOptions = {}): FetchText {
  const {
    userAgent = USER_AGENT,
    minIntervalMs = 5000,
    timeoutMs = 20_000,
    retries = 2,
    fetchImpl = fetch,
    sleep = defaultSleep,
    now = Date.now,
  } = options;
  const lastRequestAt = new Map<string, number>();

  async function waitForTurn(host: string) {
    const last = lastRequestAt.get(host);
    if (last !== undefined) {
      const wait = last + minIntervalMs - now();
      if (wait > 0) await sleep(wait);
    }
    lastRequestAt.set(host, now());
  }

  return async function fetchText(url: string): Promise<string> {
    const host = new URL(url).host;
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      await waitForTurn(host);
      try {
        const response = await fetchImpl(url, {
          headers: { 'User-Agent': userAgent, Accept: 'text/html,application/xml;q=0.9,*/*;q=0.8' },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (response.ok) return await response.text();
        lastError = new Error(`GET ${url} failed with HTTP ${response.status}`);
        if (response.status < 500 && response.status !== 429) break;
      } catch (error) {
        lastError = error;
      }
      if (attempt < retries) await sleep(minIntervalMs * (attempt + 1));
    }
    throw lastError instanceof Error ? lastError : new Error(String(lastError));
  };
}
