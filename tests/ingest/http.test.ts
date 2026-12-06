import { describe, expect, it } from 'vitest';
import { createPoliteFetcher } from '../../scripts/ingest/http';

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
});
