import { afterEach, describe, expect, it, vi } from 'vitest';
import type { EventContext } from '../lib/types';
import { onRequestGet } from './rates';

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

describe('GET /api/rates', () => {
  it('主源 open.er-api 成功时返回标准结构并设置 3600s 缓存', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('open.er-api.com/v6/latest/CNY')) {
        return jsonResponse({
          result: 'success',
          base_code: 'CNY',
          time_last_update_unix: 1_735_000_000,
          rates: { USD: 0.14, EUR: 0.13, JPY: 21.5 },
        });
      }
      throw new Error(`unexpected ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await onRequestGet(context('https://tools.example/api/rates?base=CNY'));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('public, max-age=3600');
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      ok: true,
      base: 'CNY',
      source: 'open.er-api.com',
      updatedAt: new Date(1_735_000_000 * 1000).toISOString(),
    });
    expect(body.rates).toMatchObject({ CNY: 1, USD: 0.14, EUR: 0.13, JPY: 21.5 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('非法 base 回退 CNY', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toContain('/latest/CNY');
      return jsonResponse({ result: 'success', base_code: 'CNY', rates: { USD: 0.14 } });
    });
    vi.stubGlobal('fetch', fetchMock);
    const response = await onRequestGet(context('https://tools.example/api/rates?base=US'));
    expect(response.status).toBe(200);
    expect(((await response.json()) as Record<string, unknown>).base).toBe('CNY');
  });

  it('主源失败时回退 Frankfurter', async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('open.er-api.com')) return new Response('down', { status: 500 });
      if (url.includes('api.frankfurter.app')) {
        return jsonResponse({ base: 'CNY', date: '2026-12-22', rates: { USD: 0.14, EUR: 0.13 } });
      }
      throw new Error(`unexpected ${url}`);
    });
    vi.stubGlobal('fetch', fetchMock);
    const response = await onRequestGet(context('https://tools.example/api/rates'));
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.source).toBe('frankfurter.app');
    expect(body.rates).toMatchObject({ CNY: 1, USD: 0.14 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('两个源都失败时返回 502 JSON', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('down', { status: 500 })),
    );
    const response = await onRequestGet(context('https://tools.example/api/rates'));
    expect(response.status).toBe(502);
    expect(((await response.json()) as Record<string, unknown>).ok).toBe(false);
  });
});
