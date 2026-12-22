/**
 * WP-11 汇率换算纯逻辑：13 个主流币种的交叉换算、基准对照表与双源回退。
 * 所有汇率均以 `rates[base] = 1` 为基准；交叉汇率 = rates[to] / rates[from]。
 */

export interface CurrencyInfo {
  code: string;
  name: string;
  symbol: string;
  digits: number;
}

export const CURRENCIES: readonly CurrencyInfo[] = [
  { code: 'CNY', name: '人民币', symbol: '¥', digits: 2 },
  { code: 'USD', name: '美元', symbol: '$', digits: 2 },
  { code: 'EUR', name: '欧元', symbol: '€', digits: 2 },
  { code: 'JPY', name: '日元', symbol: '¥', digits: 0 },
  { code: 'GBP', name: '英镑', symbol: '£', digits: 2 },
  { code: 'HKD', name: '港元', symbol: 'HK$', digits: 2 },
  { code: 'KRW', name: '韩元', symbol: '₩', digits: 0 },
  { code: 'AUD', name: '澳元', symbol: 'A$', digits: 2 },
  { code: 'CAD', name: '加元', symbol: 'C$', digits: 2 },
  { code: 'SGD', name: '新加坡元', symbol: 'S$', digits: 2 },
  { code: 'TWD', name: '新台币', symbol: 'NT$', digits: 2 },
  { code: 'CHF', name: '瑞士法郎', symbol: 'Fr', digits: 2 },
  { code: 'THB', name: '泰铢', symbol: '฿', digits: 2 },
] as const;

export const CURRENCY_CODES: readonly string[] = CURRENCIES.map((currency) => currency.code);

export function getCurrencyInfo(code: string): CurrencyInfo | undefined {
  return CURRENCIES.find((currency) => currency.code === code.toUpperCase());
}

export interface RatesData {
  base: string;
  updatedAt: string;
  rates: Record<string, number>;
  source: string;
}

export function sanitizeRateMap(input: unknown): Record<string, number> {
  const rates: Record<string, number> = {};
  if (!input || typeof input !== 'object') return rates;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    const code = key.toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) continue;
    rates[code] = value;
  }
  return rates;
}

function normalizeBase(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : fallback;
}

/**
 * 归一化两种数据源：
 * 1. 本仓库 `/api/rates` 返回的 `{ base, updatedAt, rates }`；
 * 2. 浏览器直连 open.er-api.com 的原始 `{ base_code, time_last_update_unix, rates }`。
 */
export function normalizeRatesPayload(payload: unknown, fallbackBase = 'CNY'): RatesData | null {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload as Record<string, unknown>;
  if (raw.result !== undefined && raw.result !== 'success') return null;
  const base = normalizeBase(raw.base ?? raw.base_code, fallbackBase);
  const rates = sanitizeRateMap(raw.rates);
  if (Object.keys(rates).length === 0) return null;
  rates[base] = 1;

  let updatedAt: string | undefined;
  if (typeof raw.updatedAt === 'string' && raw.updatedAt.trim()) {
    updatedAt = raw.updatedAt;
  } else if (typeof raw.time_last_update_unix === 'number' && raw.time_last_update_unix > 0) {
    updatedAt = new Date(raw.time_last_update_unix * 1000).toISOString();
  } else if (typeof raw.time_last_update_utc === 'string') {
    const parsed = Date.parse(raw.time_last_update_utc);
    if (Number.isFinite(parsed)) updatedAt = new Date(parsed).toISOString();
  }

  return {
    base,
    updatedAt: updatedAt ?? new Date().toISOString(),
    rates,
    source: typeof raw.source === 'string' ? raw.source : 'open.er-api.com',
  };
}

/** 交叉汇率：1 单位 from 可兑换多少 to；缺少币种或数据非法返回 null。 */
export function crossRate(from: string, to: string, rates: Record<string, number>): number | null {
  const source = rates[from.toUpperCase()];
  const target = rates[to.toUpperCase()];
  if (typeof source !== 'number' || typeof target !== 'number') return null;
  if (!Number.isFinite(source) || !Number.isFinite(target) || source <= 0 || target <= 0) return null;
  if (from.toUpperCase() === to.toUpperCase()) return 1;
  const value = target / source;
  return Number.isFinite(value) ? value : null;
}

/** 金额换算（内部保持双精度，展示时再格式化）。 */
export function convertCurrency(
  amount: number,
  from: string,
  to: string,
  rates: Record<string, number>,
): number | null {
  if (!Number.isFinite(amount)) return null;
  const rate = crossRate(from, to, rates);
  if (rate === null) return null;
  const converted = amount * rate;
  return Number.isFinite(converted) ? converted : null;
}

/** 以指定基准金额生成多币种对照表。 */
export interface RateRow {
  code: string;
  name: string;
  rate: number;
  converted: number;
}

export function buildRateTable(
  amount: number,
  base: string,
  rates: Record<string, number>,
): RateRow[] {
  const rows: RateRow[] = [];
  for (const currency of CURRENCIES) {
    const rate = crossRate(base, currency.code, rates);
    if (rate === null) continue;
    rows.push({
      code: currency.code,
      name: currency.name,
      rate,
      converted: amount * rate,
    });
  }
  return rows;
}

export function formatAmount(amount: number, code: string): string {
  if (!Number.isFinite(amount)) return '—';
  const info = getCurrencyInfo(code);
  const digits = info?.digits ?? 2;
  try {
    return new Intl.NumberFormat('zh-CN', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(amount);
  } catch {
    return amount.toFixed(digits);
  }
}

export function formatRate(rate: number | null): string {
  if (rate === null || !Number.isFinite(rate)) return '—';
  if (rate >= 1000) return rate.toFixed(2);
  if (rate >= 1) return rate.toFixed(4);
  return rate.toFixed(6);
}

export interface RatesFetchResult {
  data: RatesData;
  origin: 'edge' | 'direct';
}

/** 优先同源 `/api/rates`，失败时直连 open.er-api.com 兜底。 */
export async function fetchRates(
  base: string,
  fetcher: typeof fetch = fetch,
): Promise<RatesFetchResult> {
  const code = normalizeBase(base, 'CNY');
  try {
    const response = await fetcher(`/api/rates?base=${encodeURIComponent(code)}`);
    if (response.ok) {
      const payload = await response.json();
      const data = normalizeRatesPayload(payload, code);
      if (data) return { data, origin: 'edge' };
    }
  } catch {
    // 继续走直连兜底。
  }

  const response = await fetcher(`https://open.er-api.com/v6/latest/${encodeURIComponent(code)}`);
  if (!response.ok) throw new Error(`汇率请求失败（HTTP ${response.status}）`);
  const payload = await response.json();
  const data = normalizeRatesPayload(payload, code);
  if (!data) throw new Error('汇率数据格式异常');
  return { data, origin: 'direct' };
}

/** 更新时间显示为本地时间字符串；无法解析时回退原值。 */
export function formatUpdatedAt(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())} ${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
}
