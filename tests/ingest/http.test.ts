import { describe, expect, it } from 'vitest';
import {
  BudgetExceededError,
  createPoliteFetcher,
  RateLimitedError,
  RequestBudget,
} from '../../scripts/ingest/http';

function fakeClock() {
  let time = 0;
  const sleeps: number[] = [];
  return {
    now: () => time,
    sleep: async (ms: number) => {
      sleeps.push(ms);
      time += ms;
    },
    sleeps,
  };
}

const respond = (status: number, body = 'ok') => new Response(body, { status });

function redirect(location: string, status = 302, cookies: string[] = []) {
  const headers = new Headers({ Location: location });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return new Response(null, { status, headers });
}

interface Call {
  url: string;
  cookie: string | null;
  redirect: RequestRedirect | undefined;
}

/** A fake fetch that records each request and answers with `handler`. */
function recordingFetch(handler: (url: string, cookie: string | null) => Response) {
  const calls: Call[] = [];
  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const cookie = new Headers(init?.headers).get('Cookie');
    calls.push({ url, cookie, redirect: init?.redirect });
    return handler(url, cookie);
  };
  return { calls, fetchImpl };
}

describe('createPoliteFetcher', () => {
  it('spaces out requests to the same host but not across hosts', async () => {
    const clock = fakeClock();
    const fetchText = createPoliteFetcher({
      minIntervalMs: 5000,
      fetchImpl: async () => respond(200),
      ...clock,
    });
    await fetchText('https://a.example/1');
    await fetchText('https://b.example/1');
    await fetchText('https://a.example/2');
    expect(clock.sleeps).toEqual([5000]);
  });

  it('sends a descriptive user agent', async () => {
    let userAgent: string | null = null;
    const fetchText = createPoliteFetcher({
      fetchImpl: async (_url, init) => {
        userAgent = new Headers(init?.headers).get('User-Agent');
        return respond(200);
      },
      ...fakeClock(),
    });
    await fetchText('https://a.example/');
    expect(userAgent).toMatch(/^AgoraBot\//);
  });

  it('retries server errors and then succeeds', async () => {
    const statuses = [503, 503, 200];
    const fetchText = createPoliteFetcher({
      retries: 2,
      fetchImpl: async () => respond(statuses.shift() ?? 200, 'body'),
      ...fakeClock(),
    });
    await expect(fetchText('https://a.example/')).resolves.toBe('body');
  });

  it('does not retry client errors', async () => {
    let calls = 0;
    const fetchText = createPoliteFetcher({
      fetchImpl: async () => {
        calls++;
        return respond(404);
      },
      ...fakeClock(),
    });
    await expect(fetchText('https://a.example/')).rejects.toThrow('HTTP 404');
    expect(calls).toBe(1);
  });

  it('keeps a session cookie through a redirect to the same URL, spacing every hop', async () => {
    const clock = fakeClock();
    const { calls, fetchImpl } = recordingFetch((url, cookie) =>
      cookie?.includes('SESSabc=xyz')
        ? respond(200, 'listing')
        : redirect(url, 302, ['SESSabc=xyz; path=/; domain=.a.example; HttpOnly; Secure']),
    );
    const fetchText = createPoliteFetcher({ fetchImpl, ...clock });
    await expect(fetchText('https://a.example/list?page=0')).resolves.toBe('listing');
    await fetchText('https://a.example/post/1');
    expect(calls).toEqual([
      { url: 'https://a.example/list?page=0', cookie: null, redirect: 'manual' },
      { url: 'https://a.example/list?page=0', cookie: 'SESSabc=xyz', redirect: 'manual' },
      { url: 'https://a.example/post/1', cookie: 'SESSabc=xyz', redirect: 'manual' },
    ]);
    expect(clock.sleeps).toEqual([5000, 5000]);
  });

  it('keeps cookies per host', async () => {
    const { calls, fetchImpl } = recordingFetch((url) =>
      url.startsWith('https://a.example/start')
        ? redirect('https://b.example/end', 302, ['a_only=1'])
        : respond(200),
    );
    const fetchText = createPoliteFetcher({ fetchImpl, ...fakeClock() });
    await fetchText('https://a.example/start');
    await fetchText('https://a.example/again');
    expect(calls.map((c) => [c.url, c.cookie])).toEqual([
      ['https://a.example/start', null],
      ['https://b.example/end', null],
      ['https://a.example/again', 'a_only=1'],
    ]);
  });

  it('resolves relative Location headers against the current URL', async () => {
    const { calls, fetchImpl } = recordingFetch((url) =>
      url.endsWith('/old/page') ? redirect('../new/page?x=1', 301) : respond(200, 'moved'),
    );
    const fetchText = createPoliteFetcher({ fetchImpl, ...fakeClock() });
    await expect(fetchText('https://a.example/dir/old/page')).resolves.toBe('moved');
    expect(calls.at(-1)?.url).toBe('https://a.example/dir/new/page?x=1');
  });

  it('follows at most five redirects and does not retry past the cap', async () => {
    const { calls, fetchImpl } = recordingFetch((url) => redirect(`${url}x`, 307));
    const fetchText = createPoliteFetcher({ fetchImpl, retries: 2, ...fakeClock() });
    await expect(fetchText('https://a.example/')).rejects.toThrow(/more than 5 times/);
    expect(calls).toHaveLength(6);
  });

  it('throws RateLimitedError on HTTP 429 without retrying', async () => {
    const { calls, fetchImpl } = recordingFetch(() => respond(429, 'slow down'));
    const fetchText = createPoliteFetcher({ fetchImpl, retries: 2, ...fakeClock() });
    await expect(fetchText('https://a.example/')).rejects.toBeInstanceOf(RateLimitedError);
    expect(calls).toHaveLength(1);
  });

  it('reports Retry-After when the server sends one', async () => {
    const fetchText = createPoliteFetcher({
      fetchImpl: async () => new Response(null, { status: 429, headers: { 'Retry-After': '120' } }),
      ...fakeClock(),
    });
    await expect(fetchText('https://a.example/')).rejects.toThrow(
      'GET https://a.example/ was rate limited (HTTP 429); Retry-After: 120',
    );
  });

  it('spends the request budget on every hop and throws once it is exhausted', async () => {
    const { calls, fetchImpl } = recordingFetch((url) =>
      url.endsWith('/hop') ? redirect('/landed') : respond(200),
    );
    const fetchText = createPoliteFetcher({ fetchImpl, ...fakeClock() });
    const budget = new RequestBudget(3);
    await fetchText('https://a.example/hop', { budget });
    await fetchText('https://a.example/one', { budget });
    expect(budget.used).toBe(3);
    await expect(fetchText('https://a.example/two', { budget })).rejects.toBeInstanceOf(
      BudgetExceededError,
    );
    expect(calls).toHaveLength(3);
  });
});
