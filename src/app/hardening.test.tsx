import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearNewsFreshCacheForTest, onRequestGet as newsOnRequestGet } from '../../functions/api/news';
import type { EventContext } from '../../functions/lib/types';
import { ErrorBoundary } from '../shared/components/ErrorBoundary';
import { ToolLayout } from '../shared/components/ToolLayout';
import { createAppStore, STORAGE_KEY, useAppStore } from '../shared/store';
import { CommandPalette } from './CommandPalette';
import { HomeRightRail } from './HomeRightRail';

beforeEach(() => {
  useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
  clearNewsFreshCacheForTest();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('站点优化加固断言（tools.ncxiaofeng.top）', () => {
  it('commandOpen 不写入持久化存储，恢复时强制为 false', () => {
    const bag = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => bag.get(k) ?? null,
      setItem: (k: string, v: string) => void bag.set(k, v),
      removeItem: (k: string) => void bag.delete(k),
    };
    const store1 = createAppStore(fakeStorage);
    store1.getState().setCommandOpen(true);
    store1.getState().toggleFavorite('json-tool');

    const raw = bag.get(STORAGE_KEY) ?? '';
    expect(raw).not.toContain('commandOpen');

    // 模拟脏数据里残留 commandOpen: true
    bag.set(
      STORAGE_KEY,
      JSON.stringify({ state: { theme: 'dark', favorites: ['json-tool'], recentTools: [], commandOpen: true }, version: 0 }),
    );
    const store2 = createAppStore(fakeStorage);
    expect(store2.getState().commandOpen).toBe(false);
    expect(store2.getState().favorites).toEqual(['json-tool']);
  });

  it('ToolLayout 非 studio 模式二级顶栏粘在 TopBar 下方（top-14）', () => {
    const { container } = render(
      <MemoryRouter>
        <ToolLayout toolId="json-tool" title="JSON" description="desc" runtime="local">
          <div>body</div>
        </ToolLayout>
      </MemoryRouter>,
    );
    const header = container.querySelector('header');
    expect(header?.className).toContain('top-14');
    expect(header?.className).not.toContain('top-0');
  });

  it('CommandPalette 包含 listbox 语义并展示我的收藏分组', () => {
    useAppStore.setState({ favorites: ['json-tool'], recentTools: [], commandOpen: true });
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    const listbox = screen.getByRole('listbox', { name: '工具列表' });
    expect(within(listbox).getByText('我的收藏')).toBeInTheDocument();
  });

  it('移动端窄屏视口下 HomeRightRail 不挂载隐藏子面板、不触发无效请求', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width: 1023px'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    render(
      <MemoryRouter>
        <HomeRightRail />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('region', { name: '近期热闻' })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('GET /api/news?fresh=1 对同 IP 短时间重复强刷做 10s 冷却复用', async () => {
    let calls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes('v2ex.com')) {
          calls += 1;
          return new Response(
            JSON.stringify([{ id: 1, title: 'V2EX 帖子', url: 'https://v2ex.com/t/1', replies: 3 }]),
            { status: 200, headers: { 'content-type': 'application/json' } },
          );
        }
        throw new Error('rss skip');
      }),
    );

    const makeCtx = (): EventContext => ({
      request: new Request('https://tools.ncxiaofeng.top/api/news?channel=dev&fresh=1', {
        headers: { 'cf-connecting-ip': '203.0.113.55' },
      }),
      env: {},
      params: {},
      waitUntil: () => {},
      next: async () => new Response('ok'),
      data: {},
    });

    const first = await newsOnRequestGet(makeCtx());
    expect(first.status).toBe(200);
    expect(calls).toBe(1);

    const second = await newsOnRequestGet(makeCtx());
    expect(second.status).toBe(200);
    expect(calls).toBe(1);
  });

  it('ErrorBoundary 捕获渲染异常并提供恢复入口', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    function Boom(): never {
      throw new Error('chunk failed');
    }
    render(
      <MemoryRouter>
        <ErrorBoundary>
          <Boom />
        </ErrorBoundary>
      </MemoryRouter>,
    );
    expect(screen.getByText('页面加载遇到了一点问题')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /重新加载页面/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '返回首页' })).toBeInTheDocument();
    spy.mockRestore();
  });
});
