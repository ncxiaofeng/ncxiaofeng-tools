import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { TOOLS, getToolById, isReady } from '../registry/tools';
import { useAppStore } from '../shared/store';
import { MINI_LEDGER_STORAGE_KEY } from '../tools/mini-ledger/engine/ledger';

/** WP-8：5 项零后端工具（含 PWA 静态资源）冒烟与注册校验。 */
const WP8_TOOLS = [
  { id: 'mini-ledger', title: '极简轻记账', category: 'daily', featured: true },
  { id: 'finance-calc', title: '理财计算器', category: 'calc', featured: false },
  { id: 'bmi-bmr', title: 'BMI 与基础代谢计算', category: 'calc', featured: false },
  { id: 'date-diff', title: '日期间隔与时间戳转换', category: 'calc', featured: false },
  { id: 'data-backup', title: '全站数据备份与恢复', category: 'daily', featured: false },
] as const;

function publicFile(relative: string): string {
  return resolve(process.cwd(), 'public', relative);
}

beforeEach(() => {
  useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
});

describe('WP-8 工具注册与路由冒烟', () => {
  it('5 项工具均注册为 ready / local，分类与精选标记正确且无重复 ID', () => {
    const ids = TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const spec of WP8_TOOLS) {
      const tool = getToolById(spec.id);
      expect(tool, `缺少工具 ${spec.id}`).toBeDefined();
      expect(isReady(tool!)).toBe(true);
      expect(tool?.status).toBe('ready');
      expect(tool?.runtime).toBe('local');
      expect(tool?.category).toBe(spec.category);
      expect(Boolean(tool?.featured)).toBe(spec.featured);
      expect(tool?.keywords.length).toBeGreaterThan(0);
      expect(tool?.description.length).toBeGreaterThan(0);
      expect(tool?.icon.length).toBeGreaterThan(0);
      expect(tool?.name).toBe(spec.title);
      expect(typeof tool?.loader).toBe('function');
    }
    expect(MINI_LEDGER_STORAGE_KEY).toBe('fengtools:mini-ledger');
  });

  it('5 项工具全部具备独立懒加载入口', () => {
    const loaders = WP8_TOOLS.map((spec) => getToolById(spec.id)?.loader);
    expect(new Set(loaders).size).toBe(WP8_TOOLS.length);
  });

  it.each(WP8_TOOLS)('/tool/$id 懒加载并渲染：$title', async (spec) => {
    render(
      <MemoryRouter initialEntries={[`/tool/${spec.id}`]}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: spec.title })).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe(spec.id);
  });
});

describe('WP-8 PWA 离线增强', () => {
  it('manifest 补全名称、主题色、显示模式与多尺寸图标', () => {
    const manifest = JSON.parse(readFileSync(publicFile('manifest.webmanifest'), 'utf8')) as {
      name: string;
      short_name: string;
      theme_color: string;
      background_color: string;
      display: string;
      icons: { src: string; sizes: string; type: string; purpose: string }[];
    };
    expect(manifest.name).toBe('小枫工具箱 · FengTools');
    expect(manifest.short_name).toBe('FengTools');
    expect(manifest.theme_color).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(manifest.background_color).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);
    const sizes = manifest.icons.map((icon) => icon.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(manifest.icons.some((icon) => icon.purpose.includes('maskable'))).toBe(true);
    for (const icon of manifest.icons) {
      expect(icon.src.startsWith('/')).toBe(true);
      expect(existsSync(publicFile(icon.src.replace(/^\//, ''))), `缺少图标 ${icon.src}`).toBe(true);
    }
  });

  it('sw.js 仅缓存同源 GET 静态产物，HTML 用 Network-First、静态资产用 SWR，并清理旧缓存', () => {
    const sw = readFileSync(publicFile('sw.js'), 'utf8');
    expect(sw).toContain("request.method !== 'GET'");
    expect(sw).toContain('url.origin !== self.location.origin');
    expect(sw).toContain("url.pathname.startsWith('/api/')");
    expect(sw).toContain('async function networkFirst');
    expect(sw).toContain('async function staleWhileRevalidate');
    expect(sw).toContain("request.mode === 'navigate'");
    expect(sw).toContain('event.respondWith(networkFirst(request))');
    expect(sw).toContain('event.respondWith(staleWhileRevalidate(request, event))');
    expect(sw).toContain('caches.delete(key)');
    expect(sw).toContain('self.skipWaiting()');
    expect(sw).toContain('self.clients.claim()');
    // 不应存在明显的未定义引用
    expect(sw).not.toContain('waitUntilSafe');
  });

  it('main.tsx 仅在生产环境且支持 serviceWorker 时静默注册 /sw.js', () => {
    const main = readFileSync(resolve(process.cwd(), 'src', 'main.tsx'), 'utf8');
    expect(main).toContain('import.meta.env.PROD');
    expect(main).toContain("'serviceWorker' in navigator");
    expect(main).toContain("navigator.serviceWorker.register('/sw.js')");
    expect(main).toContain('.catch(');
  });
});
