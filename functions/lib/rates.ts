/** WP-11 汇率纯逻辑：归一化两个免 Key 汇率源的响应。 */

export interface RatesPayload {
  base: string;
  updatedAt: string;
  rates: Record<string, number>;
  source: string;
}

interface OpenErApiResponse {
  result?: string;
  base_code?: string;
  time_last_update_unix?: number;
  time_last_update_utc?: string;
  rates?: Record<string, unknown>;
}

interface FrankfurterResponse {
  base?: string;
  date?: string;
  rates?: Record<string, unknown>;
}

export function normalizeCurrencyCode(value: unknown, fallback = 'CNY'): string {
  if (typeof value !== 'string') return fallback;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : fallback;
}

/** 过滤非法汇率（NaN / Infinity / 非正数 / 非 3 位货币码）。 */
export function sanitizeRates(input: unknown): Record<string, number> {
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

function isoFromUnix(seconds: unknown): string | null {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) return null;
  return new Date(seconds * 1000).toISOString();
}

function safeIso(value: string | undefined): string | null {
  if (typeof value !== 'string') return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
}

/** 归一化 open.er-api.com/v6/latest/{base}。 */
export function normalizeOpenErApi(payload: unknown, requestedBase: string): RatesPayload | null {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload as OpenErApiResponse;
  if (raw.result && raw.result !== 'success') return null;
  const base = normalizeCurrencyCode(raw.base_code, requestedBase);
  const rates = sanitizeRates(raw.rates);
  if (Object.keys(rates).length === 0) return null;
  rates[base] = 1;
  return {
    base,
    updatedAt:
      isoFromUnix(raw.time_last_update_unix) ??
      safeIso(raw.time_last_update_utc) ??
      new Date().toISOString(),
    rates,
    source: 'open.er-api.com',
  };
}

/** 归一化 Frankfurter 兜底源 `{ base, date, rates }`。 */
export function normalizeFrankfurter(payload: unknown, requestedBase: string): RatesPayload | null {
  if (!payload || typeof payload !== 'object') return null;
  const raw = payload as FrankfurterResponse;
  const base = normalizeCurrencyCode(raw.base, requestedBase);
  const rates = sanitizeRates(raw.rates);
  if (Object.keys(rates).length === 0) return null;
  rates[base] = 1;
  const updatedAt =
    typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
      ? `${raw.date}T00:00:00.000Z`
      : new Date().toISOString();
  return { base, updatedAt, rates, source: 'frankfurter.app' };
}
