import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EventContext } from '../lib/types';
import { onRequestGet } from './news';

function context(url: string): EventContext {
  return {
    request: new Request(url),
    env: {},
    params: {},
    waitUntil: () => {},
    next: async () => new Response('ok'),
    data: {},
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GET /api/news', () => {
  it('channel=dev 时 V2EX 单源失败不拖垮 Hacker News 结果', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('v2ex.com')) {
        throw new Error('v2ex timeout');
      }
      if (url.includes('topstories.json')) {
        return jsonResponse([101, 102]);
      }
      if (url.endsWith('/item/101.json')) {
        return jsonResponse({
          id: 101,
          title: 'First story',
          url: 'https://example.com/first',
          score: 50,
          time: 1_735_000_000,
          type: 'story',
        });
      }
      if (url.endsWith('/item/102.json')) {
        return jsonResponse({
          id: 102,
          title: 'Second story',
          score: 80,
          time: 1_735_000_100,
          type: 'story',
        });
      }
      throw new Error(`unexpected ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await onRequestGet(context('https://tools.example/api/news?channel=dev'));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=600');
    const body = (await response.json()) as {
      ok: boolean;
      channel: string;
      items: Array<{ title: string; url: string; source: string }>;
    };
    expect(body.ok).toBe(true);
    expect(body.channel).toBe('dev');
    expect(body.items).toHaveLength(2);
    expect(body.items[0]?.title).toBe('Second story');
    expect(body.items[0]?.url).toBe('https://news.ycombinator.com/item?id=102');
    expect(body.items.every((item) => item.source === 'Hacker News')).toBe(true);
  });

  it('channel=tech 时 36Kr RSS 失败仍返回 Hacker News', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('36kr.com')) throw new Error('rss timeout');
      if (url.includes('topstories.json')) return jsonResponse([201]);
      if (url.endsWith('/item/201.json')) {
        return jsonResponse({
          id: 201,
          title: 'Tech story',
          url: 'https://example.com/tech',
          score: 10,
          time: 1_735_000_200,
          type: 'story',
        });
      }
      throw new Error(`unexpected ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await onRequestGet(context('https://tools.example/api/news?channel=tech'));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { items: Array<{ title: string }> };
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.title).toBe('Tech story');
  });

  it('未知频道回退 tech；全部源失败时返回 502', async () => {
    const okFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('topstories.json')) return jsonResponse([]);
      if (url.includes('36kr.com')) throw new Error('rss timeout');
      throw new Error(`unexpected ${url}`);
    });
    vi.stubGlobal('fetch', okFetch);
    const fallback = await onRequestGet(context('https://tools.example/api/news?channel=nope'));
    expect(fallback.status).toBe(200);
    expect(((await fallback.json()) as { channel: string }).channel).toBe('tech');

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('all down');
      }),
    );
    const failed = await onRequestGet(context('https://tools.example/api/news?channel=zh'));
    expect(failed.status).toBe(502);
    expect(((await failed.json()) as { ok: boolean }).ok).toBe(false);
  });
});
