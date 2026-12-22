/**
 * WP-11 热闻纯逻辑：RSS / Atom / Hacker News / V2EX JSON 归一化解析。
 * 不依赖 DOM / DOMParser / 第三方 XML 库，可在 Cloudflare Workers 与 Vitest 中直接运行。
 */

export type NewsChannel = 'tech' | 'dev' | 'zh';

export interface NewsItem {
  id: string;
  title: string;
  url: string;
  source: string;
  score?: number;
  publishedAt?: string;
}

export interface NewsFeed {
  channel: NewsChannel;
  updatedAt: string;
  items: NewsItem[];
}

export const NEWS_CHANNEL_VALUES: readonly NewsChannel[] = ['tech', 'dev', 'zh'];

export function parseNewsChannel(value: string | null | undefined): NewsChannel {
  return value === 'dev' || value === 'zh' ? value : 'tech';
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ldquo: '“',
  rdquo: '”',
  lsquo: '‘',
  rsquo: '’',
  hellip: '…',
  mdash: '—',
  ndash: '–',
};

/** 解码常见 XML / HTML 实体（含十进制与十六进制数字实体）。 */
export function decodeEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#(\d+);?/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&([a-z][a-z0-9]+);/gi, (match, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? match);
}

function stripCdata(input: string): string {
  return input.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

/** 去掉 HTML 标签并折叠空白；用于标题与摘要的纯文本化。 */
export function stripHtml(input: string): string {
  return decodeEntities(stripCdata(input).replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tag: string): string | undefined {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = block.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i'));
  return match ? match[1] : undefined;
}

function extractAtomLink(block: string): string | undefined {
  const match = block.match(/<link\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*\/?>/i);
  return match ? decodeEntities(match[1]) : undefined;
}

/** 将常见日期字符串转为 ISO；无法解析时返回 undefined。 */
export function toIsoDate(value: string | undefined | null): string | undefined {
  if (!value) return undefined;
  const cleaned = stripHtml(value);
  if (!cleaned) return undefined;
  const parsed = Date.parse(cleaned);
  if (!Number.isFinite(parsed)) return undefined;
  return new Date(parsed).toISOString();
}

function normalizeUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  let url = decodeEntities(stripCdata(value)).trim();
  if (url.startsWith('//')) url = `https:${url}`;
  if (!/^https?:\/\//i.test(url)) return undefined;
  return url;
}

/** 解析 RSS 2.0 `<item>` 与 Atom `<entry>`，按出现顺序返回。 */
export function parseRssItems(xml: string, source: string, limit = 20): NewsItem[] {
  if (!xml || typeof xml !== 'string') return [];
  const blocks: string[] = [];
  for (const match of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    blocks.push(match[1]);
  }
  for (const match of xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry>/gi)) {
    blocks.push(match[1]);
  }

  const items: NewsItem[] = [];
  const seen = new Set<string>();
  for (const block of blocks) {
    if (items.length >= limit) break;
    const titleRaw = extractTag(block, 'title');
    const title = titleRaw ? stripHtml(titleRaw) : '';
    if (!title) continue;
    const rssLink = extractTag(block, 'link');
    const rawLink = rssLink ?? extractAtomLink(block);
    const guid = extractTag(block, 'guid') ?? extractTag(block, 'id');
    let url = normalizeUrl(rawLink ?? undefined);
    if (!url) {
      const candidate = guid ? decodeEntities(stripCdata(guid)).trim() : '';
      url = normalizeUrl(candidate);
    }
    if (!url) continue;
    const idBase = guid ? stripHtml(guid) : url;
    const id = `${source}:${idBase}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const pubRaw =
      extractTag(block, 'pubDate') ??
      extractTag(block, 'published') ??
      extractTag(block, 'updated') ??
      extractTag(block, 'dc:date');
    const publishedAt = toIsoDate(pubRaw);
    const item: NewsItem = { id, title, url, source };
    if (publishedAt) item.publishedAt = publishedAt;
    items.push(item);
  }
  return items;
}

interface RawHackerNewsItem {
  id?: unknown;
  title?: unknown;
  url?: unknown;
  time?: unknown;
  score?: unknown;
  type?: unknown;
  deleted?: unknown;
  dead?: unknown;
}

/** 归一化 Hacker News Firebase item JSON。 */
export function normalizeHackerNews(
  payload: unknown,
  limit = 20,
  source = 'Hacker News',
): NewsItem[] {
  if (!Array.isArray(payload)) return [];
  const items: NewsItem[] = [];
  const seen = new Set<string>();
  for (const raw of payload as RawHackerNewsItem[]) {
    if (items.length >= limit) break;
    if (!raw || typeof raw !== 'object') continue;
    if (raw.deleted || raw.dead) continue;
    if (typeof raw.title !== 'string' || !raw.title.trim()) continue;
    if (raw.type === 'job' || raw.type === 'comment') continue;
    const id = typeof raw.id === 'number' || typeof raw.id === 'string' ? String(raw.id) : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const url =
      normalizeUrl(typeof raw.url === 'string' ? raw.url : undefined) ??
      `https://news.ycombinator.com/item?id=${encodeURIComponent(id)}`;
    const item: NewsItem = {
      id: `${source}:${id}`,
      title: stripHtml(raw.title),
      url,
      source,
    };
    if (typeof raw.score === 'number' && Number.isFinite(raw.score)) item.score = raw.score;
    if (typeof raw.time === 'number' && Number.isFinite(raw.time)) {
      item.publishedAt = new Date(raw.time * 1000).toISOString();
    }
    items.push(item);
  }
  return items;
}

interface RawV2exTopic {
  id?: unknown;
  title?: unknown;
  url?: unknown;
  content?: unknown;
  replies?: unknown;
  created?: unknown;
  node?: unknown;
}

/** 归一化 V2EX Hot Topics JSON（数组，或包在 `data` 字段中）。 */
export function normalizeV2exTopics(
  payload: unknown,
  limit = 20,
  source = 'V2EX',
): NewsItem[] {
  const list = Array.isArray(payload)
    ? payload
    : payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown }).data)
      ? ((payload as { data: unknown[] }).data)
      : [];
  const items: NewsItem[] = [];
  const seen = new Set<string>();
  for (const raw of list as RawV2exTopic[]) {
    if (items.length >= limit) break;
    if (!raw || typeof raw !== 'object') continue;
    if (typeof raw.title !== 'string' || !raw.title.trim()) continue;
    const id = typeof raw.id === 'number' || typeof raw.id === 'string' ? String(raw.id) : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const fallbackUrl = `https://www.v2ex.com/t/${encodeURIComponent(id)}`;
    const url = normalizeUrl(typeof raw.url === 'string' ? raw.url : undefined) ?? fallbackUrl;
    const nodeTitle =
      raw.node && typeof raw.node === 'object' && typeof (raw.node as { title?: unknown }).title === 'string'
        ? (raw.node as { title: string }).title
        : '';
    const item: NewsItem = {
      id: `${source}:${id}`,
      title: stripHtml(raw.title),
      url,
      source: nodeTitle ? `${source} · ${nodeTitle}` : source,
    };
    if (typeof raw.replies === 'number' && Number.isFinite(raw.replies)) item.score = raw.replies;
    if (typeof raw.created === 'number' && Number.isFinite(raw.created)) {
      item.publishedAt = new Date(raw.created * 1000).toISOString();
    }
    items.push(item);
  }
  return items;
}

/** 按 URL 去重、按发布时间倒序（无时间则按热度）合并多源结果。 */
export function mergeNewsItems(items: readonly NewsItem[], limit = 30): NewsItem[] {
  const seen = new Set<string>();
  const merged: NewsItem[] = [];
  for (const item of items) {
    const key = item.url.replace(/\/+$/, '').toLowerCase();
    if (!item.title || !item.url || seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  merged.sort((a, b) => {
    const aTime = a.publishedAt ? Date.parse(a.publishedAt) : Number.NaN;
    const bTime = b.publishedAt ? Date.parse(b.publishedAt) : Number.NaN;
    if (Number.isFinite(aTime) && Number.isFinite(bTime) && aTime !== bTime) return bTime - aTime;
    if (Number.isFinite(aTime) && !Number.isFinite(bTime)) return -1;
    if (!Number.isFinite(aTime) && Number.isFinite(bTime)) return 1;
    return (b.score ?? 0) - (a.score ?? 0);
  });
  return merged.slice(0, limit);
}

/** 统一热闻响应外壳。 */
export function buildNewsFeed(channel: NewsChannel, items: readonly NewsItem[]): NewsFeed {
  return {
    channel,
    updatedAt: new Date().toISOString(),
    items: mergeNewsItems(items, 30),
  };
}
