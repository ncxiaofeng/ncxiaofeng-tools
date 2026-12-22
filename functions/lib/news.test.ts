import { describe, expect, it } from 'vitest';
import {
  buildNewsFeed,
  decodeEntities,
  mergeNewsItems,
  normalizeHackerNews,
  normalizeV2exTopics,
  parseNewsChannel,
  parseRssItems,
  stripHtml,
  toIsoDate,
  type NewsItem,
} from './news';

const RSS_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel>
  <title>示例源</title>
  <item>
    <title><![CDATA[Hello <b>World</b> &amp; More]]></title>
    <link><![CDATA[https://example.com/a]]></link>
    <guid isPermaLink="false">guid-a</guid>
    <pubDate>Tue, 22 Dec 2026 10:00:00 GMT</pubDate>
  </item>
  <item>
    <title>第二篇 &amp; 标题</title>
    <link>https://example.com/b</link>
    <guid>guid-b</guid>
    <dc:date>2026-12-22T09:00:00Z</dc:date>
  </item>
  <item>
    <title>缺少链接的条目</title>
    <guid>guid-c</guid>
  </item>
  <item>
    <title>重复 GUID</title>
    <link>https://example.com/duplicate</link>
    <guid>guid-b</guid>
  </item>
</channel></rss>`;

const ATOM_XML = `<feed xmlns="http://www.w3.org/2005/Atom">
  <entry>
    <title>Atom Post</title>
    <link href="https://example.com/atom" />
    <id>atom-1</id>
    <updated>2026-12-22T08:00:00Z</updated>
  </entry>
</feed>`;

describe('RSS / Atom 解析', () => {
  it('解析 RSS item：CDATA、实体、guid 去重、跳过缺链接条目', () => {
    const items = parseRssItems(RSS_XML, '示例源');
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: '示例源:guid-a',
      title: 'Hello World & More',
      url: 'https://example.com/a',
      source: '示例源',
      publishedAt: '2026-12-22T10:00:00.000Z',
    });
    expect(items[1]?.title).toBe('第二篇 & 标题');
    expect(items[1]?.publishedAt).toBe('2026-12-22T09:00:00.000Z');
  });

  it('解析 Atom entry 的 link href 与 updated', () => {
    const items = parseRssItems(ATOM_XML, 'Atom 源');
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      id: 'Atom 源:atom-1',
      title: 'Atom Post',
      url: 'https://example.com/atom',
      publishedAt: '2026-12-22T08:00:00.000Z',
    });
  });

  it('limit 生效且为空输入安全返回', () => {
    expect(parseRssItems(RSS_XML, '示例源', 1)).toHaveLength(1);
    expect(parseRssItems('', '源')).toEqual([]);
  });

  it('实体解码与 HTML 清理', () => {
    expect(decodeEntities('a &amp; b &lt;c&gt; &#x4e2d;&#25991;')).toBe('a & b <c> 中文');
    expect(stripHtml('<p>标题 &amp; <b>重点</b></p>')).toBe('标题 & 重点');
    expect(toIsoDate('not a date')).toBeUndefined();
  });
});

describe('Hacker News JSON 归一化', () => {
  it('过滤 dead / deleted / job / 无标题项，并补全讨论链接', () => {
    const items = normalizeHackerNews([
      { id: 1, title: 'Show HN: Tool', url: 'https://example.com/tool', score: 120, time: 1_700_000_000, type: 'story' },
      { id: 2, title: 'Ask HN: No URL', score: 8, time: 1_700_000_100, type: 'story' },
      { id: 3, title: 'Dead', dead: true, url: 'https://example.com/dead' },
      { id: 4, title: 'Deleted', deleted: true },
      { id: 5, title: 'Job', url: 'https://example.com/job', type: 'job' },
      { id: 6, title: '   ', url: 'https://example.com/blank' },
    ]);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: 'Hacker News:1',
      title: 'Show HN: Tool',
      url: 'https://example.com/tool',
      source: 'Hacker News',
      score: 120,
    });
    expect(items[0]?.publishedAt).toBe(new Date(1_700_000_000 * 1000).toISOString());
    expect(items[1]?.url).toBe('https://news.ycombinator.com/item?id=2');
    expect(normalizeHackerNews({ not: 'an array' })).toEqual([]);
  });
});

describe('V2EX JSON 归一化', () => {
  it('兼容数组与 data 包装，补全协议相对 URL，并保留节点名', () => {
    const topics = normalizeV2exTopics({
      data: [
        {
          id: 100,
          title: '一个 V2EX 热帖',
          url: '//www.v2ex.com/t/100',
          replies: 42,
          created: 1_700_000_000,
          node: { title: '分享创造' },
        },
        { id: 101, title: '', url: 'https://www.v2ex.com/t/101' },
        { id: 100, title: '重复 ID', url: 'https://www.v2ex.com/t/100' },
      ],
    });
    expect(topics).toHaveLength(1);
    expect(topics[0]).toMatchObject({
      id: 'V2EX:100',
      title: '一个 V2EX 热帖',
      url: 'https://www.v2ex.com/t/100',
      source: 'V2EX · 分享创造',
      score: 42,
      publishedAt: new Date(1_700_000_000 * 1000).toISOString(),
    });
  });

  it('数组根结构同样支持', () => {
    expect(normalizeV2exTopics([{ id: 1, title: 'A', url: 'https://www.v2ex.com/t/1' }])).toHaveLength(1);
    expect(normalizeV2exTopics(null)).toEqual([]);
  });
});

describe('多源合并', () => {
  const items: NewsItem[] = [
    { id: '1', title: '旧闻', url: 'https://example.com/old', source: 'A', publishedAt: '2026-12-20T00:00:00.000Z' },
    { id: '2', title: '新闻', url: 'https://example.com/new', source: 'B', publishedAt: '2026-12-22T00:00:00.000Z' },
    { id: '3', title: '重复新闻', url: 'https://example.com/new/', source: 'C', publishedAt: '2026-12-22T00:00:00.000Z' },
    { id: '4', title: '无时间高热度', url: 'https://example.com/hot', source: 'D', score: 999 },
    { id: '5', title: '', url: 'https://example.com/empty', source: 'E' },
  ];

  it('按 URL 去重、发布时间倒序并限制条数', () => {
    const merged = mergeNewsItems(items);
    expect(merged.map((item) => item.title)).toEqual(['新闻', '旧闻', '无时间高热度']);
    expect(mergeNewsItems(items, 1)).toHaveLength(1);
  });

  it('频道解析与响应外壳', () => {
    expect(parseNewsChannel('dev')).toBe('dev');
    expect(parseNewsChannel('zh')).toBe('zh');
    expect(parseNewsChannel('tech')).toBe('tech');
    expect(parseNewsChannel('unknown')).toBe('tech');
    expect(parseNewsChannel(null)).toBe('tech');
    const feed = buildNewsFeed('dev', items);
    expect(feed.channel).toBe('dev');
    expect(feed.items).toHaveLength(3);
    expect(feed.updatedAt).toBeTruthy();
  });
});
