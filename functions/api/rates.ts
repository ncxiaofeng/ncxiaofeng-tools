import { errorResponse, fetchJson, jsonResponse } from '../lib/http';
import {
  normalizeCurrencyCode,
  normalizeFrankfurter,
  normalizeOpenErApi,
} from '../lib/rates';
import type { PagesFunction } from '../lib/types';

const CACHE_HEADERS = { 'cache-control': 'public, max-age=3600' };

export const onRequestGet: PagesFunction = async ({ request }) => {
  const url = new URL(request.url);
  const base = normalizeCurrencyCode(url.searchParams.get('base') ?? 'CNY', 'CNY');

  try {
    const primary = await fetchJson<unknown>(
      `https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`,
      { timeoutMs: 6000 },
    );
    const normalized = normalizeOpenErApi(primary, base);
    if (normalized) {
      return jsonResponse({ ok: true, ...normalized }, { headers: CACHE_HEADERS });
    }
  } catch {
    // 主源失败时静默尝试 Frankfurter 兜底。
  }

  try {
    const fallback = await fetchJson<unknown>(
      `https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}`,
      { timeoutMs: 6000 },
    );
    const normalized = normalizeFrankfurter(fallback, base);
    if (normalized) {
      return jsonResponse({ ok: true, ...normalized }, { headers: CACHE_HEADERS });
    }
  } catch {
    // 两个源都失败，返回统一 502。
  }

  return errorResponse(502, '汇率服务暂时不可用，请稍后重试');
};
