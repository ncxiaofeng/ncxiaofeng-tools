/** 边缘接口通用 HTTP / 上游抓取工具（无第三方依赖）。 */

export function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { ...init, headers });
}

export function errorResponse(
  status: number,
  error: string,
  extra: Record<string, unknown> = {},
): Response {
  return jsonResponse({ ok: false, error, ...extra }, { status });
}

export interface FetchOptions extends RequestInit {
  timeoutMs?: number;
}

/** 带超时的 fetch：超时会主动 abort 并抛出可读错误，避免单个上游拖垮整体。 */
export async function fetchWithTimeout(url: string, options: FetchOptions = {}): Promise<Response> {
  const { timeoutMs = 5000, ...init } = options;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/** 抓取 JSON；非 2xx 或非法 JSON 均抛出错误，由调用方决定回退或返回 502。 */
export async function fetchJson<T>(url: string, options: FetchOptions = {}): Promise<T> {
  const { timeoutMs, headers, ...rest } = options;
  const response = await fetchWithTimeout(url, {
    ...rest,
    timeoutMs,
    headers: { accept: 'application/json', ...(headers ?? {}) },
  });
  if (!response.ok) {
    throw new Error(`Upstream ${response.status} for ${url}`);
  }
  return (await response.json()) as T;
}

/** 抓取文本（RSS / Atom）；非 2xx 抛出错误。 */
export async function fetchText(url: string, options: FetchOptions = {}): Promise<string> {
  const { timeoutMs, headers, ...rest } = options;
  const response = await fetchWithTimeout(url, {
    ...rest,
    timeoutMs,
    headers: {
      accept: 'application/rss+xml, application/xml, text/xml, */*',
      ...(headers ?? {}),
    },
  });
  if (!response.ok) {
    throw new Error(`Upstream ${response.status} for ${url}`);
  }
  return await response.text();
}

/** 读取同源请求中的客户端 IP（优先 Cloudflare 注入头，绝不落库明文）。 */
export function readClientIp(request: Request): string {
  const cfIp = request.headers.get('cf-connecting-ip');
  if (cfIp && cfIp.trim()) return cfIp.trim();
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp && realIp.trim()) return realIp.trim();
  return 'unknown';
}
