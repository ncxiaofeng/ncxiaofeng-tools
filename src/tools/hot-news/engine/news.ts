/** WP-11 热闻展示辅助纯函数。 */

export type HotNewsChannel = 'tech' | 'dev' | 'zh';

export interface HotNewsItem {
  id: string;
  title: string;
  url: string;
  source: string;
  score?: number;
  publishedAt?: string;
}

/** 关键词本地筛选：标题 / 来源 / 频道关键词，大小写不敏感。 */
export function filterNewsItems(items: readonly HotNewsItem[], keyword: string): HotNewsItem[] {
  const needle = keyword.trim().toLowerCase();
  if (!needle) return [...items];
  return items.filter(
    (item) =>
      item.title.toLowerCase().includes(needle) ||
      item.source.toLowerCase().includes(needle) ||
      item.url.toLowerCase().includes(needle),
  );
}

/** 相对时间：刚刚 / N 分钟前 / N 小时前 / N 天前 / YYYY-MM-DD。 */
export function formatRelativeTime(iso: string | undefined, now = Date.now()): string {
  if (!iso) return '';
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return '';
  const diff = now - timestamp;
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  if (diff < 30 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`;
  const date = new Date(timestamp);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
