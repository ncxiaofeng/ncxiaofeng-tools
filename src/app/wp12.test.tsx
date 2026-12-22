import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../App';
import { useAppStore } from '../shared/store';
import { HOME_WEATHER_CITY_KEY } from './HomeWeatherStrip';

const WEATHER_DAILY = Array.from({ length: 7 }, (_, index) => ({
  date: `2026-12-${String(22 + index).padStart(2, '0')}`,
  weatherCode: index === 0 ? 0 : 1,
  max: 5,
  min: -5,
  precipitationProbability: 20,
}));

function weatherPayload(city: string) {
  return {
    ok: true,
    location: {
      name: city,
      admin1: city === '北京' ? '北京市' : '市区',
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
    daily: WEATHER_DAILY,
    updatedAt: '2026-12-22T02:00:00.000Z',
    source: 'open-meteo',
    units: { temperature: '°C', windSpeed: 'km/h' },
  };
}

const NEWS_ITEMS: Record<'tech' | 'dev' | 'zh', Array<Record<string, unknown>>> = {
  tech: Array.from({ length: 7 }, (_, index) => ({
    id: `tech:${index}`,
    title: index === 0 ? 'Mock Story About Compilers' : `科技热闻示例 ${index}`,
    url: `https://example.com/news-${index}`,
    source: 'Hacker News',
    score: 42 - index,
    publishedAt: '2026-12-22T01:00:00.000Z',
  })),
  dev: [
    {
      id: 'dev:1',
      title: '开发者热闻：前端性能优化',
      url: 'https://example.com/dev-1',
      source: 'V2EX',
    },
  ],
  zh: [
    {
      id: 'zh:1',
      title: '精选热闻：效率工具',
      url: 'https://example.com/zh-1',
      source: '少数派',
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
  {
    id: 8,
    nickname: '安全测试',
    category: 'chat',
    content: '<img src=x onerror=alert(1)>',
    createdAt: 1_735_000_100_000,
  },
];

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

interface FetchMockOptions {
  weatherStatus?: number;
  guestbookPostError?: { status: number; message: string };
}

function installFetchMock(options: FetchMockOptions = {}) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const method = init?.method ?? 'GET';

    if (url.startsWith('/api/weather')) {
      if (options.weatherStatus) {
        return jsonResponse({ ok: false, error: '天气源不可用' }, options.weatherStatus);
      }
      const city = new URL(url, 'https://home.test').searchParams.get('city') ?? '北京';
      return jsonResponse(weatherPayload(city));
    }

    if (url.startsWith('/api/news')) {
      const channel = new URL(url, 'https://home.test').searchParams.get('channel') ?? 'tech';
      const key = channel === 'dev' || channel === 'zh' ? channel : 'tech';
      return jsonResponse({
        ok: true,
        channel: key,
        updatedAt: '2026-12-22T02:00:00.000Z',
        items: NEWS_ITEMS[key],
      });
    }

    if (url.startsWith('/api/guestbook')) {
      if (method === 'POST') {
        if (options.guestbookPostError) {
          return jsonResponse(
            { ok: false, error: options.guestbookPostError.message },
            options.guestbookPostError.status,
          );
        }
        return jsonResponse(
          {
            ok: true,
            item: {
              id: 99,
              nickname: '测试用户',
              category: 'bug',
              content: '页面有一处小问题',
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
        pageSize: 4,
        total: GUESTBOOK_ITEMS.length,
        hasMore: false,
      });
    }

    return new Response('not found', { status: 404 });
  });
}

function renderHome() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <App />
    </MemoryRouter>,
  );
}

function renderRoute(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

function readSource(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8');
}

function requestedUrls(fetchMock: ReturnType<typeof installFetchMock>): string[] {
  return fetchMock.mock.calls.map(([input]) =>
    typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url,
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

describe('WP-12 首页天气信息流胶囊', () => {
  it('展示当前天气，可展开查询、切换热门城市、搜索城市并持久化，Esc 收起', async () => {
    renderHome();

    const trigger = await screen.findByRole('button', {
      name: /天气胶囊：北京 3°C 晴朗/,
    });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveTextContent('北京');
    expect(trigger).toHaveTextContent('3°C');
    expect(trigger).toHaveTextContent('晴朗');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('region', { name: '天气快捷查询' });
    expect(within(panel).getByLabelText('城市搜索')).toHaveValue('北京');
    expect(within(panel).getByText('体感')).toBeInTheDocument();
    expect(within(panel).getByText('湿度')).toBeInTheDocument();
    expect(within(panel).getByText('风速')).toBeInTheDocument();
    expect(
      within(panel).getByRole('list', { name: '未来 3 天天气简报' }).children,
    ).toHaveLength(3);
    expect(within(panel).getByRole('link', { name: /查看完整 7 日预报/ })).toHaveAttribute(
      'href',
      '/tool/weather-query',
    );

    fireEvent.click(within(panel).getByRole('button', { name: '上海' }));
    await waitFor(() =>
      expect(requestedUrls(fetchMock)).toContain(
        `/api/weather?city=${encodeURIComponent('上海')}`,
      ),
    );
    await within(panel).findByText('上海 · 市区 · 中国');
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /天气胶囊：上海 3°C 晴朗/ }),
      ).toHaveAttribute('aria-expanded', 'true'),
    );
    expect(localStorage.getItem(HOME_WEATHER_CITY_KEY)).toBe('上海');

    fireEvent.change(within(panel).getByLabelText('城市搜索'), { target: { value: '南昌' } });
    fireEvent.click(within(panel).getByRole('button', { name: '查询城市天气' }));
    await waitFor(() =>
      expect(requestedUrls(fetchMock)).toContain(
        `/api/weather?city=${encodeURIComponent('南昌')}`,
      ),
    );
    await within(panel).findByText('南昌 · 市区 · 中国');
    expect(localStorage.getItem(HOME_WEATHER_CITY_KEY)).toBe('南昌');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: '天气快捷查询' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /天气胶囊：南昌 3°C 晴朗/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('首次加载读取 fengtools:weather-city 中的城市', async () => {
    localStorage.setItem(HOME_WEATHER_CITY_KEY, '南昌');
    renderHome();
    await screen.findByRole('button', { name: /天气胶囊：南昌 3°C 晴朗/ });
    expect(requestedUrls(fetchMock)).toContain(`/api/weather?city=${encodeURIComponent('南昌')}`);
  });

  it('天气接口失败时安静降级为可点击的「天气查询」胶囊，不抛未捕获错误', async () => {
    fetchMock = installFetchMock({ weatherStatus: 503 });
    vi.stubGlobal('fetch', fetchMock);
    renderHome();

    const trigger = await screen.findByRole('button', { name: /天气查询/ });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(trigger);
    const panel = screen.getByRole('region', { name: '天气快捷查询' });
    expect(within(panel).getByLabelText('城市搜索')).toBeInTheDocument();
    expect(within(panel).getByText(/天气数据暂时不可用/)).toBeInTheDocument();
  });
});

describe('WP-12 宽屏右侧热闻与留言小格子', () => {
  it('热闻格子仅展示前 6 条，外链安全新窗口打开，三频道与 fresh 强刷生效', async () => {
    renderHome();

    const region = await screen.findByRole('region', { name: '近期热闻' });
    const firstLink = await within(region).findByRole('link', {
      name: /Mock Story About Compilers/,
    });
    expect(firstLink).toHaveAttribute('href', 'https://example.com/news-0');
    expect(firstLink).toHaveAttribute('target', '_blank');
    expect(firstLink).toHaveAttribute('rel', 'noopener noreferrer');
    expect(region.querySelectorAll('a[target="_blank"]')).toHaveLength(6);
    expect(within(region).getByRole('link', { name: /完整热闻/ })).toHaveAttribute(
      'href',
      '/tool/hot-news',
    );

    // 首次加载走可缓存接口。
    expect(requestedUrls(fetchMock)).toContain('/api/news?channel=tech');

    fireEvent.click(within(region).getByRole('button', { name: '开发' }));
    await waitFor(() => expect(requestedUrls(fetchMock)).toContain('/api/news?channel=dev'));
    await within(region).findByRole('link', { name: /开发者热闻/ });

    fireEvent.click(within(region).getByRole('button', { name: '刷新热闻' }));
    await waitFor(() =>
      expect(requestedUrls(fetchMock).some((url) => /^\/api\/news\?channel=dev&fresh=1&_t=\d+$/.test(url))).toBe(
        true,
      ),
    );

    fireEvent.click(within(region).getByRole('button', { name: '精选' }));
    await waitFor(() => expect(requestedUrls(fetchMock)).toContain('/api/news?channel=zh'));
    await within(region).findByRole('link', { name: /精选热闻/ });
  });

  it('留言格子纯文本渲染，快速表单可选昵称并提交，成功后刷新列表', async () => {
    renderHome();

    const region = await screen.findByRole('region', { name: '留言许愿' });
    expect(await within(region).findByText('许愿一个离线天气工具')).toBeInTheDocument();
    expect(within(region).getByText('先行者')).toBeInTheDocument();
    expect(within(region).getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(region.querySelector('img')).toBeNull();
    expect(within(region).getByRole('link', { name: /完整留言板/ })).toHaveAttribute(
      'href',
      '/tool/guestbook',
    );

    const getCallsBefore = fetchMock.mock.calls.filter(
      ([url, init]) =>
        String(url).startsWith('/api/guestbook') &&
        ((init as RequestInit | undefined)?.method ?? 'GET') === 'GET',
    ).length;

    fireEvent.change(within(region).getByLabelText('留言昵称'), {
      target: { value: '测试用户' },
    });
    fireEvent.change(within(region).getByLabelText('留言分类'), {
      target: { value: 'bug' },
    });
    fireEvent.change(within(region).getByLabelText('留言内容'), {
      target: { value: '页面有一处小问题' },
    });
    fireEvent.click(within(region).getByRole('button', { name: '发布留言' }));

    await waitFor(() => {
      const postCalls = fetchMock.mock.calls.filter(
        ([url, init]) =>
          String(url) === '/api/guestbook' &&
          (init as RequestInit | undefined)?.method === 'POST',
      );
      expect(postCalls).toHaveLength(1);
    });
    const postCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url) === '/api/guestbook' && (init as RequestInit | undefined)?.method === 'POST',
    );
    const posted = JSON.parse(String((postCall?.[1] as RequestInit | undefined)?.body)) as Record<
      string,
      unknown
    >;
    expect(posted).toEqual({
      nickname: '测试用户',
      category: 'bug',
      content: '页面有一处小问题',
      website: '',
    });

    expect(await within(region).findByRole('status')).toHaveTextContent('留言已发布');
    await waitFor(() => {
      const getCalls = fetchMock.mock.calls.filter(
        ([url, init]) =>
          String(url).startsWith('/api/guestbook') &&
          ((init as RequestInit | undefined)?.method ?? 'GET') === 'GET',
      ).length;
      expect(getCalls).toBeGreaterThan(getCallsBefore);
    });
  });

  it('昵称留空时使用匿名兜底；服务端限流提示原样展示', async () => {
    fetchMock = installFetchMock({
      guestbookPostError: { status: 429, message: '发得太快啦，请稍后再试' },
    });
    vi.stubGlobal('fetch', fetchMock);
    renderHome();

    const region = await screen.findByRole('region', { name: '留言许愿' });
    await within(region).findByText('许愿一个离线天气工具');

    fireEvent.change(within(region).getByLabelText('留言内容'), {
      target: { value: '再来一条留言' },
    });
    expect(within(region).getByRole('button', { name: '发布留言' })).toBeEnabled();
    fireEvent.click(within(region).getByRole('button', { name: '发布留言' }));

    expect(await within(region).findByRole('alert')).toHaveTextContent('发得太快啦，请稍后再试');
    const postCall = fetchMock.mock.calls.find(
      ([url, init]) =>
        String(url) === '/api/guestbook' && (init as RequestInit | undefined)?.method === 'POST',
    );
    const posted = JSON.parse(String((postCall?.[1] as RequestInit | undefined)?.body)) as Record<
      string,
      unknown
    >;
    expect(posted).toMatchObject({ nickname: '匿名访客', website: '' });
  });
});

describe('WP-12 移动端右下角悬浮按钮与弹层', () => {
  it('竖向悬浮按钮打开热闻/留言抽屉，支持关闭按钮、遮罩与 Esc 关闭', async () => {
    renderHome();

    const newsDock = await screen.findByRole('button', { name: '热闻' });
    const guestbookDock = screen.getByRole('button', { name: '留言' });
    const dock = newsDock.parentElement;
    expect(dock).not.toBeNull();
    expect(dock).toHaveClass(
      'fixed',
      'right-4',
      'bottom-4',
      'z-40',
      'flex',
      'flex-col',
      'gap-2.5',
      'lg:hidden',
    );
    expect(guestbookDock.parentElement).toBe(dock);
    expect(newsDock.querySelector('svg')).not.toBeNull();
    expect(guestbookDock.querySelector('svg')).not.toBeNull();

    // 打开热闻弹层：内容与桌面共用，链接具备安全属性。
    fireEvent.click(newsDock);
    const newsDialog = await screen.findByRole('dialog', { name: '近期热闻' });
    const dialogLink = await within(newsDialog).findByRole('link', {
      name: /Mock Story About Compilers/,
    });
    expect(dialogLink).toHaveAttribute('target', '_blank');
    expect(dialogLink).toHaveAttribute('rel', 'noopener noreferrer');

    // 关闭按钮。
    fireEvent.click(within(newsDialog).getByRole('button', { name: '关闭热闻面板' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // 点击遮罩关闭。
    fireEvent.click(screen.getByRole('button', { name: '热闻' }));
    await screen.findByRole('dialog', { name: '近期热闻' });
    const overlay = document.querySelector('[data-home-mobile-overlay]');
    expect(overlay).not.toBeNull();
    fireEvent.click(overlay as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    // 留言弹层 + Esc 关闭。
    fireEvent.click(screen.getByRole('button', { name: '留言' }));
    const guestbookDialog = await screen.findByRole('dialog', { name: '留言许愿' });
    expect(
      await within(guestbookDialog).findByText('许愿一个离线天气工具'),
    ).toBeInTheDocument();
    expect(within(guestbookDialog).getByLabelText('留言内容')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('弹层打开时卸载桌面右侧边栏，避免窄屏重复交互节点', async () => {
    renderHome();
    expect(await screen.findByRole('region', { name: '近期热闻' })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: '热闻' }));
    await screen.findByRole('dialog', { name: '近期热闻' });
    expect(screen.queryByRole('region', { name: '近期热闻' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: '留言许愿' })).not.toBeInTheDocument();
  });
});

describe('WP-12 热闻手动刷新与缓存策略', () => {
  it('/tool/hot-news 首次加载走缓存接口，点击刷新才带 fresh=1 与时间戳', async () => {
    renderRoute('/tool/hot-news');
    expect(
      await screen.findByRole('heading', { name: '近期热闻聚合' }),
    ).toBeInTheDocument();
    await screen.findByRole('link', { name: /Mock Story About Compilers/ });

    const initialNewsCall = fetchMock.mock.calls.find(([input]) =>
      String(input).startsWith('/api/news'),
    );
    expect(String(initialNewsCall?.[0])).toBe('/api/news?channel=tech');

    fireEvent.click(screen.getByRole('button', { name: '刷新' }));
    await waitFor(() =>
      expect(
        requestedUrls(fetchMock).some((url) =>
          /^\/api\/news\?channel=tech&fresh=1&_t=\d+$/.test(url),
        ),
      ).toBe(true),
    );
  });

  it('首页与边栏源码使用约定语义类、安全外链与纯文本渲染，不引入危险 HTML 注入', () => {
    const homePage = readSource('src/app/HomePage.tsx');
    const rightRail = readSource('src/app/HomeRightRail.tsx');
    const mobileDock = readSource('src/app/HomeMobileDock.tsx');
    const weatherStrip = readSource('src/app/HomeWeatherStrip.tsx');

    expect(homePage).toContain('max-w-[1520px]');
    expect(homePage).toContain(
      'lg:grid lg:grid-cols-[204px_minmax(0,1fr)_284px] lg:gap-6 xl:grid-cols-[220px_minmax(0,1fr)_304px] xl:gap-7',
    );
    expect(homePage).toContain('grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3');
    expect(homePage).toContain('HomeWeatherStrip');
    expect(homePage).toContain('HomeRightRail');
    expect(homePage).toContain('HomeMobileDock');

    expect(rightRail).toContain(
      'hidden lg:flex lg:flex-col lg:gap-4 lg:sticky lg:top-[72px] lg:self-start',
    );
    expect(rightRail).toContain('target="_blank"');
    expect(rightRail).toContain('rel="noopener noreferrer"');
    expect(rightRail).toContain('name="website"');
    expect(rightRail).toContain('fresh=1&_t=${Date.now()}');
    expect(rightRail).not.toContain('dangerouslySetInnerHTML');
    expect(rightRail).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);

    expect(mobileDock).toContain('fixed right-4 bottom-4 z-40 flex flex-col gap-2.5 lg:hidden');
    expect(mobileDock).toContain('HotNewsPanel');
    expect(mobileDock).toContain('GuestbookPanel');

    expect(weatherStrip).toContain('fetchWeatherForCity');
    expect(weatherStrip).toContain('describeWmo');
    expect(weatherStrip).toContain("'fengtools:weather-city'");
    expect(weatherStrip).toContain('aria-expanded');
    expect(weatherStrip).toContain('查看完整 7 日预报');
    expect(weatherStrip).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
