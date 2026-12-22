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
  it('channel=dev 时 V2EX 单源失败不拖垮阮一峰博客结果', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('v2ex.com')) {
        throw new Error('v2ex timeout');
      }
      if (url.includes('ruanyifeng.com')) {
        return new Response(
          `<?xml version="1.0" encoding="utf-8"?><feed xmlns="http://www.w3.org/2005/Atom">
            <entry>
              <title>科技爱好者周刊第 330 期</title>
              <link href="https://www.ruanyifeng.com/blog/2026/12/weekly-330.html"/>
              <id>tag:ruanyifeng:330</id>
              <updated>2026-12-20T08:00:00Z</updated>
            </entry>
          </feed>`,
          { status: 200, headers: { 'content-type': 'application/xml' } },
        );
      }
      throw new Error(`unexpected ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await onRequestGet(context('https://tools.example/api/news?channel=dev'));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=180');
    const body = (await response.json()) as {
      ok: boolean;
      channel: string;
      items: Array<{ title: string; url: string; source: string }>;
    };
    expect(body.ok).toBe(true);
    expect(body.channel).toBe('dev');
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.title).toBe('科技爱好者周刊第 330 期');
    expect(body.items[0]?.source).toBe('阮一峰博客');
  });

  it('channel=tech 时中文 RSS 失败仍返回 Hacker News', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('ithome.com') || url.includes('solidot.org')) throw new Error('rss timeout');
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

  it('fresh=1 时照常拉取上游，但返回 no-store 绕过 CDN 与浏览器缓存', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('v2ex.com')) {
        return jsonResponse([
          {
            id: 9001,
            title: 'V2EX 手动刷新热帖',
            url: 'https://v2ex.com/t/9001',
            content: '手动刷新时拉取到的上游内容',
            replies: 12,
            node: { title: '分享创造' },
          },
        ]);
      }
      if (url.includes('ruanyifeng.com')) throw new Error('ruanyifeng timeout');
      throw new Error(`unexpected ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await onRequestGet(
      context('https://tools.example/api/news?channel=dev&fresh=1&_t=1735000000000'),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = (await response.json()) as {
      ok: boolean;
      channel: string;
      items: Array<{ title: string }>;
    };
    expect(body.ok).toBe(true);
    expect(body.channel).toBe('dev');
    expect(body.items).toHaveLength(1);
    expect(body.items[0]?.title).toBe('V2EX 手动刷新热帖');
    expect(fetchMock).toHaveBeenCalled();
  });

  it('未知频道回退 tech；全部源失败时返回 502', async () => {
    const okFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('topstories.json')) return jsonResponse([]);
      if (url.includes('ithome.com') || url.includes('solidot.org')) throw new Error('rss timeout');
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
