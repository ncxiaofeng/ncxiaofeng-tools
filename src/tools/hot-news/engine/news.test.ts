import { describe, expect, it } from 'vitest';
import { filterNewsItems, formatRelativeTime, type HotNewsItem } from './news';

const ITEMS: HotNewsItem[] = [
  { id: '1', title: 'Rust 2027 路线图', url: 'https://example.com/rust', source: 'Hacker News' },
  { id: '2', title: 'AI 摄影工具横评', url: 'https://example.com/ai', source: '36Kr' },
  { id: '3', title: 'V2EX 热帖：独立开发', url: 'https://v2ex.com/t/1', source: 'V2EX · 分享创造' },
];

describe('热闻关键词本地筛选', () => {
  it('空关键词返回全部，大小写与来源均可匹配', () => {
    expect(filterNewsItems(ITEMS, '')).toHaveLength(3);
    expect(filterNewsItems(ITEMS, '   ')).toHaveLength(3);
    expect(filterNewsItems(ITEMS, 'rust').map((item) => item.id)).toEqual(['1']);
    expect(filterNewsItems(ITEMS, 'AI').map((item) => item.id)).toEqual(['2']);
    expect(filterNewsItems(ITEMS, 'v2ex').map((item) => item.id)).toEqual(['3']);
    expect(filterNewsItems(ITEMS, '不存在的关键词')).toEqual([]);
  });
});

describe('热闻相对时间', () => {
  const now = Date.parse('2026-12-22T12:00:00.000Z');

  it('刚刚 / 分钟 / 小时 / 天 / 绝对日期', () => {
    expect(formatRelativeTime(undefined, now)).toBe('');
    expect(formatRelativeTime('invalid', now)).toBe('');
    expect(formatRelativeTime('2026-12-22T11:59:30.000Z', now)).toBe('刚刚');
    expect(formatRelativeTime('2026-12-22T11:45:00.000Z', now)).toBe('15 分钟前');
    expect(formatRelativeTime('2026-12-22T09:00:00.000Z', now)).toBe('3 小时前');
    expect(formatRelativeTime('2026-12-20T12:00:00.000Z', now)).toBe('2 天前');
    expect(formatRelativeTime('2026-10-01T00:00:00.000Z', now)).toMatch(/^2026-10-0[12]$/);
  });
});
