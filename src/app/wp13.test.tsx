import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { CATEGORY_IDS } from '../registry/categories';
import { searchTools } from '../registry/search';
import { TOOLS, getToolById, isReady } from '../registry/tools';
import { useAppStore } from '../shared/store';

const WP13_TOOLS = [
  { id: 'text-diff', title: '文本差异对比', category: 'text', query: 'diff' },
  { id: 'cron-parser', title: 'Cron 表达式解析器', category: 'query', query: 'cron' },
  { id: 'svg-studio', title: 'SVG 预览与转换工坊', category: 'image', query: 'ico' },
  { id: 'ambient-noise', title: '专注白噪音混音台', category: 'media', query: '白噪音' },
  { id: 'teleprompter', title: '演讲镜像提词器', category: 'media', query: '提词器' },
  { id: 'radix-ip', title: '进制与 IP 子网计算器', category: 'calc', query: 'cidr' },
] as const;

function renderRoute(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
});

describe('WP-13 6 款纯本地新工具注册与检索', () => {
  it('6 款工具全部注册为 local / ready，全站已上线工具数达 59 款且 8 大分类均有上线工具', () => {
    for (const spec of WP13_TOOLS) {
      const tool = getToolById(spec.id);
      expect(tool, `缺少工具 ${spec.id}`).toBeDefined();
      expect(tool?.name).toBe(spec.title);
      expect(tool?.category).toBe(spec.category);
      expect(tool?.runtime).toBe('local');
      expect(tool?.status).toBe('ready');
      expect(isReady(tool!)).toBe(true);
      expect(tool?.keywords.length).toBeGreaterThan(0);
      expect(tool?.icon.length).toBeGreaterThan(0);
    }

    const ids = TOOLS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    const readyTools = TOOLS.filter(isReady);
    expect(readyTools).toHaveLength(59);

    // 全部 8 个分类现在均至少拥有 1 款已上线工具
    const readyCategories = new Set(readyTools.map((t) => t.category));
    expect(readyCategories.size).toBe(CATEGORY_IDS.length);
  });

  it('6 款工具均可经由 searchTools 被中英文关键词精准检出', () => {
    for (const spec of WP13_TOOLS) {
      const hitIds = searchTools(spec.query, TOOLS).map((t) => t.id);
      expect(hitIds, `搜索 "${spec.query}" 应命中 ${spec.id}`).toContain(spec.id);
    }
  });

  it('6 款工具各自拥有独立的懒加载入口', () => {
    const loaders = WP13_TOOLS.map((spec) => getToolById(spec.id)?.loader);
    expect(new Set(loaders).size).toBe(WP13_TOOLS.length);
  });
});

describe('WP-13 6 款工具路由冒烟与基础交互', () => {
  it('/tool/text-diff 正常渲染并支持互换与切换行内视图', async () => {
    renderRoute('/tool/text-diff');
    expect(await screen.findByRole('heading', { name: '文本差异对比' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '行内对比' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: '行内对比' }));
    expect(screen.getByText(/差异检视 · 行内对比/)).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe('text-diff');
  });

  it('/tool/cron-parser 正常渲染并实时推演未来 10 次触发', async () => {
    renderRoute('/tool/cron-parser');
    expect(await screen.findByRole('heading', { name: 'Cron 表达式解析器' })).toBeInTheDocument();
    expect(screen.getByText('中文自然语言解读')).toBeInTheDocument();
    expect(screen.getByText('未来 10 次触发时间')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /闰年 2 月 29 日/ }));
    expect(screen.getByDisplayValue('0 0 29 2 *')).toBeInTheDocument();
  });

  it('/tool/svg-studio 正常渲染并展示压缩统计与导出入口', async () => {
    renderRoute('/tool/svg-studio');
    expect(await screen.findByRole('heading', { name: 'SVG 预览与转换工坊' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /封装导出 \.ico/ })).toBeInTheDocument();
    expect(screen.getByLabelText('SVG 源码')).toBeInTheDocument();
  });

  it('/tool/ambient-noise 正常渲染 6 轨声景与 4 套场景预设', async () => {
    renderRoute('/tool/ambient-noise');
    expect(await screen.findByRole('heading', { name: '专注白噪音混音台' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /雨夜书房/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /海岸冥想/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /深度编码/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /篝火露营/ })).toBeInTheDocument();
    expect(screen.getByLabelText('细雨音量')).toBeInTheDocument();
  });

  it('/tool/teleprompter 正常渲染提词舞台与镜像切换', async () => {
    renderRoute('/tool/teleprompter');
    expect(await screen.findByRole('heading', { name: '演讲镜像提词器' })).toBeInTheDocument();
    const mirrorSwitch = screen.getByRole('switch', { name: '水平镜像' });
    fireEvent.click(mirrorSwitch);
    expect(mirrorSwitch).toHaveAttribute('aria-checked', 'true');
  });

  it('/tool/radix-ip 正常渲染双标签并支持切换至 IPv4 子网计算', async () => {
    renderRoute('/tool/radix-ip');
    expect(await screen.findByRole('heading', { name: '进制与 IP 子网计算器' })).toBeInTheDocument();
    expect(screen.getByLabelText('十六进制 (HEX)')).toHaveValue('D6');
    fireEvent.click(screen.getByRole('tab', { name: 'IPv4 子网计算' }));
    expect(screen.getByText('192.168.1.0/24')).toBeInTheDocument();
    expect(screen.getByText('254')).toBeInTheDocument();
  });
});
