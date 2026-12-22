import { errorResponse, fetchJson, fetchText, jsonResponse } from '../lib/http';
import {
  buildNewsFeed,
  mergeNewsItems,
  normalizeHackerNews,
  normalizeV2exTopics,
  parseNewsChannel,
  parseRssItems,
  type NewsChannel,
  type NewsItem,
} from '../lib/news';
import type { PagesFunction } from '../lib/types';

const CACHE_HEADERS = { 'cache-control': 'public, max-age=180' };
const NO_STORE_HEADERS = { 'cache-control': 'no-store' };
const SOURCE_TIMEOUT_MS = 5000;

const HN_TOP_URL = 'https://hacker-news.firebaseio.com/v0/topstories.json';
const HN_ITEM_URL = 'https://hacker-news.firebaseio.com/v0/item/';
const V2EX_HOT_URL = 'https://www.v2ex.com/api/topics/hot.json';
const ITHOME_FEED_URL = 'https://www.ithome.com/rss/';
const SOLIDOT_FEED_URL = 'https://www.solidot.org/index.rss';
const RUANYIFENG_FEED_URL = 'https://www.ruanyifeng.com/blog/atom.xml';
const SSPAI_FEED_URL = 'https://sspai.com/feed';
const IFANR_FEED_URL = 'https://www.ifanr.com/feed';

async function loadHackerNews(): Promise<NewsItem[]> {
  const ids = await fetchJson<unknown>(HN_TOP_URL, { timeoutMs: SOURCE_TIMEOUT_MS });
  if (!Array.isArray(ids)) return [];
  const topIds = ids.slice(0, 12).filter((id): id is number | string => typeof id === 'number' || typeof id === 'string');
  const settled = await Promise.allSettled(
    topIds.map((id) =>
      fetchJson<unknown>(`${HN_ITEM_URL}${encodeURIComponent(String(id))}.json`, {
        timeoutMs: SOURCE_TIMEOUT_MS,
      }),
    ),
  );
  const stories = settled
    .filter((result): result is PromiseFulfilledResult<unknown> => result.status === 'fulfilled')
    .map((result) => result.value);
  return normalizeHackerNews(stories, 15);
}

async function loadV2ex(): Promise<NewsItem[]> {
  const payload = await fetchJson<unknown>(V2EX_HOT_URL, {
    timeoutMs: SOURCE_TIMEOUT_MS,
    headers: { 'user-agent': 'ncxiaofeng-tools/1.0 (+https://tools.ncxiaofeng.top)' },
  });
  return normalizeV2exTopics(payload, 15);
}

async function loadRss(url: string, source: string): Promise<NewsItem[]> {
  const xml = await fetchText(url, {
    timeoutMs: SOURCE_TIMEOUT_MS,
    headers: { 'user-agent': 'ncxiaofeng-tools/1.0 (+https://tools.ncxiaofeng.top)' },
  });
  return parseRssItems(xml, source, 15);
}

function loadSourcesForChannel(channel: NewsChannel): Array<Promise<NewsItem[]>> {
  switch (channel) {
    case 'tech':
      return [
        loadRss(ITHOME_FEED_URL, 'IT之家'),
        loadRss(SOLIDOT_FEED_URL, 'Solidot'),
        loadHackerNews(),
      ];
    case 'dev':
      return [
        loadV2ex(),
        loadRss(RUANYIFENG_FEED_URL, '阮一峰博客'),
      ];
    case 'zh':
      return [
        loadRss(SSPAI_FEED_URL, '少数派'),
        loadRss(IFANR_FEED_URL, '爱范儿'),
      ];
    default:
      return [];
  }
}

export const onRequestGet: PagesFunction = async ({ request }) => {
  const url = new URL(request.url);
  const channel = parseNewsChannel(url.searchParams.get('channel'));
  // 手动刷新（fresh=1）必须绕过 CDN 与浏览器缓存：仍照常拉取上游，但响应禁止缓存。
  const bypassCache = url.searchParams.get('fresh') === '1';

  const settled = await Promise.allSettled(loadSourcesForChannel(channel));
  const fulfilled = settled.filter(
    (result): result is PromiseFulfilledResult<NewsItem[]> => result.status === 'fulfilled',
  );
  if (fulfilled.length === 0) {
    return errorResponse(502, '资讯源暂时不可用，请稍后重试');
  }
  const items = mergeNewsItems(
    fulfilled.flatMap((result) => result.value),
    30,
  );
  const feed = buildNewsFeed(channel, items);
  return jsonResponse(
    { ok: true, ...feed },
    { headers: bypassCache ? NO_STORE_HEADERS : CACHE_HEADERS },
  );
};
