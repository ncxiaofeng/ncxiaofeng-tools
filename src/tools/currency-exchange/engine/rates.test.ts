import { describe, expect, it } from 'vitest';
import {
  CURRENCIES,
  buildRateTable,
  convertCurrency,
  crossRate,
  formatAmount,
  formatRate,
  normalizeRatesPayload,
  sanitizeRateMap,
} from './rates';

/** 以人民币为基准的真实量级汇率（1 CNY = x 目标币种）。 */
const RATES = {
  CNY: 1,
  USD: 0.14,
  EUR: 0.13,
  JPY: 21.5,
  GBP: 0.11,
  HKD: 1.09,
  KRW: 190,
  AUD: 0.21,
  CAD: 0.19,
  SGD: 0.19,
  TWD: 4.5,
  CHF: 0.12,
  THB: 4.8,
};

describe('汇率交叉换算精度', () => {
  it('支持 13 个主流币种且代码唯一', () => {
    expect(CURRENCIES).toHaveLength(13);
    expect(new Set(CURRENCIES.map((currency) => currency.code)).size).toBe(13);
    for (const code of ['CNY', 'USD', 'EUR', 'JPY', 'GBP', 'HKD', 'KRW', 'AUD', 'CAD', 'SGD', 'TWD', 'CHF', 'THB']) {
      expect(CURRENCIES.some((currency) => currency.code === code)).toBe(true);
    }
  });

  it('以美元为基准的交叉汇率与反向汇率精确', () => {
    const usdRates = {
      USD: 1,
      CNY: 7.2,
      EUR: 0.92,
      JPY: 150,
      GBP: 0.79,
    };
    expect(crossRate('USD', 'CNY', usdRates)).toBeCloseTo(7.2, 12);
    expect(crossRate('CNY', 'USD', usdRates)).toBeCloseTo(1 / 7.2, 12);
    expect(crossRate('EUR', 'JPY', usdRates)).toBeCloseTo(150 / 0.92, 12);
    expect(crossRate('JPY', 'EUR', usdRates)).toBeCloseTo(0.92 / 150, 12);
    expect(crossRate('USD', 'USD', usdRates)).toBe(1);
    expect(crossRate('USD', 'CNY', usdRates)! * crossRate('CNY', 'USD', usdRates)!).toBeCloseTo(1, 12);
  });

  it('金额换算与小数精度', () => {
    expect(convertCurrency(100, 'EUR', 'JPY', RATES)).toBeCloseTo(100 * 21.5 / 0.13, 8);
    expect(convertCurrency(1000, 'CNY', 'USD', RATES)).toBeCloseTo(140, 8);
    expect(convertCurrency(0, 'CNY', 'USD', RATES)).toBe(0);
    expect(convertCurrency(100, 'CNY', 'XXX', RATES)).toBeNull();
    expect(convertCurrency(Number.NaN, 'CNY', 'USD', RATES)).toBeNull();
    expect(crossRate('CNY', 'USD', { CNY: 0, USD: 1 })).toBeNull();
    expect(crossRate('CNY', 'USD', { CNY: 1, USD: -1 })).toBeNull();
  });

  it('基准对照表覆盖全部已知币种', () => {
    const rows = buildRateTable(100, 'CNY', RATES);
    expect(rows).toHaveLength(13);
    const usd = rows.find((row) => row.code === 'USD');
    expect(usd?.rate).toBeCloseTo(0.14, 12);
    expect(usd?.converted).toBeCloseTo(14, 10);
    const jpy = rows.find((row) => row.code === 'JPY');
    expect(jpy?.converted).toBeCloseTo(2150, 8);
    expect(buildRateTable(100, 'CNY', { CNY: 1, USD: 0.14 })).toHaveLength(2);
  });

  it('金额与汇率格式化保持稳定', () => {
    expect(formatAmount(1234.5, 'CNY')).toContain('1,234.50');
    expect(formatAmount(1234.5, 'JPY')).toContain('1,235');
    expect(formatRate(7.2)).toBe('7.2000');
    expect(formatRate(0.14)).toBe('0.140000');
    expect(formatRate(1234.5)).toBe('1234.50');
    expect(formatRate(null)).toBe('—');
  });
});

describe('汇率响应归一化', () => {
  it('支持本站 /api/rates 与直连 open.er-api 两种格式', () => {
    const edge = normalizeRatesPayload({
      base: 'CNY',
      updatedAt: '2026-12-22T00:00:00.000Z',
      rates: { USD: 0.14 },
      source: 'open.er-api.com',
    });
    expect(edge).toEqual({
      base: 'CNY',
      updatedAt: '2026-12-22T00:00:00.000Z',
      rates: { CNY: 1, USD: 0.14 },
      source: 'open.er-api.com',
    });

    const direct = normalizeRatesPayload(
      {
        result: 'success',
        base_code: 'CNY',
        time_last_update_unix: 1_735_000_000,
        rates: { USD: 0.14 },
      },
      'CNY',
    );
    expect(direct?.rates).toEqual({ CNY: 1, USD: 0.14 });
    expect(direct?.updatedAt).toBe(new Date(1_735_000_000 * 1000).toISOString());
  });

  it('过滤非法汇率与非法货币码', () => {
    expect(sanitizeRateMap({ usd: 0.14, eur: 0, jpy: Number.NaN, gbp: -1, THB: 4.5, '12A': 1 })).toEqual({
      USD: 0.14,
      THB: 4.5,
    });
    expect(normalizeRatesPayload({ result: 'error', rates: { USD: 1 } })).toBeNull();
    expect(normalizeRatesPayload({ base: 'CNY', rates: {} })).toBeNull();
    expect(normalizeRatesPayload(null)).toBeNull();
  });
});
