import { describe, expect, it } from 'vitest';
import {
  normalizeCurrencyCode,
  normalizeFrankfurter,
  normalizeOpenErApi,
  sanitizeRates,
} from './rates';

describe('汇率响应归一化', () => {
  it('归一化 open.er-api.com 响应并补齐基准货币', () => {
    const result = normalizeOpenErApi(
      {
        result: 'success',
        base_code: 'CNY',
        time_last_update_unix: 1_735_000_000,
        rates: { USD: 0.14, EUR: 0.13, JPY: 21.5, BAD: -1, XX: 2, CNY: 1 },
      },
      'CNY',
    );
    expect(result).not.toBeNull();
    expect(result?.base).toBe('CNY');
    expect(result?.source).toBe('open.er-api.com');
    expect(result?.rates).toEqual({ USD: 0.14, EUR: 0.13, JPY: 21.5, CNY: 1 });
    expect(result?.updatedAt).toBe(new Date(1_735_000_000 * 1000).toISOString());
  });

  it('失败响应 / 空汇率返回 null', () => {
    expect(normalizeOpenErApi({ result: 'error', rates: { USD: 1 } }, 'CNY')).toBeNull();
    expect(normalizeOpenErApi({ result: 'success', rates: {} }, 'CNY')).toBeNull();
    expect(normalizeOpenErApi(null, 'CNY')).toBeNull();
  });

  it('归一化 Frankfurter 兜底源', () => {
    const result = normalizeFrankfurter(
      { base: 'CNY', date: '2026-12-22', rates: { USD: 0.14, EUR: 0.13 } },
      'CNY',
    );
    expect(result).toEqual({
      base: 'CNY',
      updatedAt: '2026-12-22T00:00:00.000Z',
      rates: { USD: 0.14, EUR: 0.13, CNY: 1 },
      source: 'frankfurter.app',
    });
    expect(normalizeFrankfurter({ base: 'CNY', rates: {} }, 'CNY')).toBeNull();
  });

  it('货币码校验与非法汇率过滤', () => {
    expect(normalizeCurrencyCode('usd')).toBe('USD');
    expect(normalizeCurrencyCode(' cny ')).toBe('CNY');
    expect(normalizeCurrencyCode('US')).toBe('CNY');
    expect(normalizeCurrencyCode('123', 'USD')).toBe('USD');
    expect(normalizeCurrencyCode(null, 'EUR')).toBe('EUR');
    expect(sanitizeRates({ usd: 1, eur: 0, jpy: Number.NaN, gbp: 0.8 })).toEqual({
      USD: 1,
      GBP: 0.8,
    });
  });
});
