import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { TOOLS, getToolById, isReady } from '../registry/tools';
import { useAppStore } from '../shared/store';

/** WP-6：10 项离线速查 / 数学 / 益智工具，id 与 ToolLayout 标题一一对应。 */
const WP6_TOOLS = [
  { id: 'periodic-table', title: '交互式化学元素周期表', category: 'learn' },
  { id: 'linux-cheat', title: 'Linux & Git 常用命令速查', category: 'query' },
  { id: 'chinese-calendar', title: '车牌归属地、星座生肖与农历速查', category: 'query' },
  { id: 'function-plot', title: '2D 数学函数图像绘制器', category: 'calc' },
  { id: 'matrix-calc', title: '线性代数矩阵计算器', category: 'calc' },
  { id: 'game-2048', title: '极简 2048', category: 'daily' },
  { id: 'game-sudoku', title: '数独挑战', category: 'daily' },
  { id: 'schulte-grid', title: '舒尔特方格与反应速度测试', category: 'learn' },
  { id: 'pomodoro-timer', title: '番茄钟与白噪音混音', category: 'daily' },
  { id: 'decision-wheel', title: '做个决定转盘与随机抽签', category: 'daily' },
] as const;

beforeEach(() => {
  useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
});

describe('WP-6 工具注册与路由冒烟', () => {
  it('10 项工具均注册为 ready，分类正确、无重复 ID 且全部本地运行', () => {
    const ids = TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const spec of WP6_TOOLS) {
      const tool = getToolById(spec.id);
      expect(tool, `缺少工具 ${spec.id}`).toBeDefined();
      expect(isReady(tool!)).toBe(true);
      expect(tool?.status).toBe('ready');
      expect(tool?.runtime).toBe('local');
      expect(tool?.category).toBe(spec.category);
      expect(Boolean(tool?.featured)).toBe(false);
      expect(tool?.keywords.length).toBeGreaterThan(0);
      expect(tool?.description.length).toBeGreaterThan(0);
      expect(tool?.icon.length).toBeGreaterThan(0);
      expect(typeof tool?.loader).toBe('function');
    }
  });

  it('10 项工具全部具备独立懒加载入口', () => {
    const loaders = WP6_TOOLS.map((spec) => getToolById(spec.id)?.loader);
    expect(new Set(loaders).size).toBe(WP6_TOOLS.length);
    expect(getToolById('not-a-wp6-tool')).toBeUndefined();
  });

  it.each(WP6_TOOLS)('/tool/$id 懒加载并渲染：$title', async (spec) => {
    render(
      <MemoryRouter initialEntries={[`/tool/${spec.id}`]}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: spec.title })).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe(spec.id);
  });
});
