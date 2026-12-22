import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { TOOLS, getToolById, isReady } from '../registry/tools';
import { useAppStore } from '../shared/store';

const WP11_TOOLS = [
  {
    id: 'weather-query',
    title: '实时天气与 7 日预报',
    category: 'query',
    featured: true,
    tags: [] as string[],
  },
  {
    id: 'currency-exchange',
    title: '实时汇率换算',
    category: 'calc',
    featured: false,
    tags: [] as string[],
  },
  {
    id: 'hot-news',
    title: '近期热闻聚合',
    category: 'query',
    featured: false,
    tags: ['popular'],
  },
  {
    id: 'guestbook',
    title: '留言板与新工具许愿池',
    category: 'daily',
    featured: false,
    tags: ['fun'],
  },
] as const;

const WEATHER_PAYLOAD = {
  ok: true,
  location: {
    name: '北京',
    admin1: '北京市',
    country: '中国',
    latitude: 39.9,
    longitude: 116.4,
    timezone: 'Asia/Shanghai',
  },
  current: {
    time: '2026-12-22T10:15',
    temperature: 3,
    apparentTemperature: 1,
    humidity: 45,
    windSpeed: 12,
    weatherCode: 0,
    isDay: true,
  },
  hourly: Array.from({ length: 24 }, (_, index) => ({
    time: `2026-12-22T${String(index).padStart(2, '0')}:00`,
    temperature: index,
    weatherCode: index === 0 ? 0 : 3,
    precipitationProbability: 10,
  })),
  daily: Array.from({ length: 7 }, (_, index) => ({
    date: `2026-12-${22 + index}`,
    weatherCode: 1,
    max: 5,
    min: -5,
    precipitationProbability: 20,
  })),
  updatedAt: '2026-12-22T02:00:00.000Z',
  source: 'open-meteo',
  units: { temperature: '°C', windSpeed: 'km/h' },
};

const RATES_PAYLOAD = {
  ok: true,
  base: 'CNY',
  updatedAt: '2026-12-22T00:00:00.000Z',
  source: 'open.er-api.com',
  rates: {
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
  },
};

const NEWS_PAYLOAD = {
  ok: true,
  channel: 'tech',
  updatedAt: '2026-12-22T02:00:00.000Z',
  items: [
    {
      id: 'hacker-news:1',
      title: 'Mock Story About Compilers',
      url: 'https://example.com/compiler',
      source: 'Hacker News',
      score: 42,
      publishedAt: '2026-12-22T01:00:00.000Z',
    },
    {
      id: '36kr:2',
      title: 'Mock 科技新闻',
      url: 'https://example.com/tech-news',
      source: '36Kr',
      publishedAt: '2026-12-22T00:00:00.000Z',
    },
  ],
};

const GUESTBOOK_ITEMS = [
  {
    id: 7,
    nickname: '先行者',
    category: 'wish',
    content: '许愿一个离线天气工具',
    createdAt: 1_735_000_000_000,
  },
];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function installFetchMock() {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = init?.method ?? 'GET';
    if (url.startsWith('/api/weather')) return jsonResponse(WEATHER_PAYLOAD);
    if (url.startsWith('/api/rates')) return jsonResponse(RATES_PAYLOAD);
    if (url.startsWith('/api/news')) return jsonResponse(NEWS_PAYLOAD);
    if (url.startsWith('/api/guestbook')) {
      if (method === 'POST') {
        return jsonResponse(
          {
            ok: true,
            item: {
              id: 99,
              nickname: '测试用户',
              category: 'chat',
              content: '这是自动化测试留言',
              createdAt: Date.now(),
            },
          },
          201,
        );
      }
      return jsonResponse({
        ok: true,
        items: GUESTBOOK_ITEMS,
        page: 1,
        pageSize: 10,
        total: GUESTBOOK_ITEMS.length,
        hasMore: false,
      });
    }
    return new Response('not found', { status: 404 });
  });
}

function readSource(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8');
}

function renderRoute(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

let fetchMock: ReturnType<typeof installFetchMock>;

beforeEach(() => {
  useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
  fetchMock = installFetchMock();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WP-11 工具注册', () => {
  it('4 项工具均注册为 edge / ready，分类、精选与标签正确', () => {
    for (const spec of WP11_TOOLS) {
      const tool = getToolById(spec.id);
      expect(tool, `缺少工具 ${spec.id}`).toBeDefined();
      expect(tool?.name).toBe(spec.title);
      expect(tool?.category).toBe(spec.category);
      expect(tool?.runtime).toBe('edge');
      expect(tool?.status).toBe('ready');
      expect(isReady(tool!)).toBe(true);
      expect(Boolean(tool?.featured)).toBe(spec.featured);
      for (const tag of spec.tags) {
        expect(tool?.tags).toContain(tag);
      }
      expect(tool?.keywords.length).toBeGreaterThan(0);
      expect(tool?.description.length).toBeGreaterThan(0);
      expect(tool?.icon.length).toBeGreaterThan(0);
    }
    const ids = TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(TOOLS.filter((tool) => isReady(tool))).toHaveLength(53);
  });

  it('4 个工具各自拥有独立懒加载入口', () => {
    const loaders = WP11_TOOLS.map((spec) => getToolById(spec.id)?.loader);
    expect(new Set(loaders).size).toBe(WP11_TOOLS.length);
  });

  it('基础设施文件与全站打点脚本已接入', () => {
    const indexHtml = readSource('index.html');
    expect(indexHtml).toContain('<script defer src="https://stats.ncxiaofeng.top/t.js"></script>');
    expect(indexHtml.indexOf('stats.ncxiaofeng.top')).toBeLessThan(indexHtml.indexOf('</head>'));

    const wrangler = readSource('wrangler.toml');
    expect(wrangler).toContain('name = "ncxiaofeng-tools"');
    expect(wrangler).toContain('compatibility_date = "2026-01-01"');
    expect(wrangler).toContain('pages_build_output_dir = "dist"');
    expect(wrangler).toContain('binding = "DB"');
    expect(wrangler).toContain('database_name = "ncxiaofeng-tools-db"');
    expect(wrangler).toContain('database_id = "TODO_REPLACE_WITH_D1_ID"');

    const migration = readSource('migrations/0001_guestbook.sql');
    expect(migration).toContain('CREATE TABLE IF NOT EXISTS guestbook_messages');
    for (const column of ['id', 'nickname', 'category', 'content', 'ip_hash', 'created_at']) {
      expect(migration).toContain(column);
    }
    expect(migration).toContain('idx_guestbook_created_at');
    expect(migration).toContain('idx_guestbook_ip_created');
  });

  it('留言板纯文本渲染且热闻外链携带安全属性', () => {
    const guestbookSource = readSource('src/tools/guestbook/index.tsx');
    expect(guestbookSource).not.toContain('dangerouslySetInnerHTML');
    expect(guestbookSource).toContain('name="website"');
    expect(guestbookSource).toContain('MAX_CONTENT = 300');
    expect(guestbookSource).toContain('{contentLength}/{MAX_CONTENT}');

    const newsSource = readSource('src/tools/hot-news/index.tsx');
    expect(newsSource).toContain('rel="noopener noreferrer"');
    expect(newsSource).toContain('target="_blank"');

    const guestbookApi = readSource('functions/api/guestbook.ts');
    const getSql = guestbookApi.slice(
      guestbookApi.indexOf('SELECT id, nickname, category, content, created_at'),
      guestbookApi.indexOf('ORDER BY created_at DESC'),
    );
    expect(getSql).not.toContain('ip_hash');
    expect(guestbookApi).toContain('hashIp');
  });
});

describe('WP-11 路由冒烟', () => {
  it('/tool/weather-query 加载天气数据并展示当前实况与视图切换', async () => {
    renderRoute('/tool/weather-query');
    expect(
      await screen.findByRole('heading', { name: '实时天气与 7 日预报' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('北京 · 北京市 · 中国')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '24 小时趋势' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '7 天预报' })).toBeInTheDocument();
    expect(screen.getAllByText(/晴朗/).length).toBeGreaterThan(0);
    expect(useAppStore.getState().recentTools[0]).toBe('weather-query');

    fireEvent.click(screen.getByRole('tab', { name: '7 天预报' }));
    expect(await screen.findByText('明天')).toBeInTheDocument();
  });

  it('/tool/currency-exchange 加载实时汇率、展示基准价与对照表', async () => {
    renderRoute('/tool/currency-exchange');
    expect(await screen.findByRole('heading', { name: '实时汇率换算' })).toBeInTheDocument();
    expect(await screen.findByText('1 CNY = 0.140000 USD')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '基准对照表' })).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe('currency-exchange');

    fireEvent.click(screen.getByRole('tab', { name: '基准对照表' }));
    expect(await screen.findByText('100.00 CNY 对照表')).toBeInTheDocument();
    expect(screen.getByText('美元')).toBeInTheDocument();
  });

  it('/tool/hot-news 加载热闻，外链安全新窗口打开并支持频道切换', async () => {
    renderRoute('/tool/hot-news');
    expect(await screen.findByRole('heading', { name: '近期热闻聚合' })).toBeInTheDocument();
    const link = await screen.findByRole('link', { name: /Mock Story About Compilers/ });
    expect(link).toHaveAttribute('href', 'https://example.com/compiler');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('tab', { name: '开发者社区' })).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe('hot-news');

    fireEvent.click(screen.getByRole('tab', { name: '开发者社区' }));
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([url]) => String(url).includes('channel=dev')),
      ).toBe(true),
    );
  });

  it('/tool/guestbook 加载留言并以纯文本渲染，可提交新留言', async () => {
    renderRoute('/tool/guestbook');
    expect(
      await screen.findByRole('heading', { name: '留言板与新工具许愿池' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('许愿一个离线天气工具')).toBeInTheDocument();
    expect(screen.getByText('先行者')).toBeInTheDocument();
    expect(document.querySelector('input[name="website"]')).not.toBeNull();
    expect(useAppStore.getState().recentTools[0]).toBe('guestbook');

    fireEvent.change(screen.getByLabelText('留言昵称'), { target: { value: '测试用户' } });
    fireEvent.change(screen.getByLabelText('留言内容'), {
      target: { value: '这是自动化测试留言' },
    });
    const submit = screen.getByRole('button', { name: '发布留言' });
    expect(submit).toBeEnabled();
    fireEvent.click(submit);

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url) === '/api/guestbook' && (init as RequestInit | undefined)?.method === 'POST',
        ),
      ).toBe(true),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('留言已发布');
    const postCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url) === '/api/guestbook' && (init as RequestInit | undefined)?.method === 'POST',
    );
    const posted = JSON.parse(String((postCall?.[1] as RequestInit | undefined)?.body)) as Record<
      string,
      unknown
    >;
    expect(posted).toMatchObject({
      nickname: '测试用户',
      content: '这是自动化测试留言',
      website: '',
    });
  });
});
