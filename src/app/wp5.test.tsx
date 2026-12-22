import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { TOOLS, getToolById, isReady } from '../registry/tools';
import { useAppStore } from '../shared/store';

/** WP-5：5 项零后端工具，id 与 ToolLayout 标题一一对应。 */
const WP5_TOOLS = [
  { id: 'pdf-toolbox', title: 'PDF 全能工具箱', runtime: 'wasm', category: 'daily', featured: true },
  { id: 'perler-beads', title: '拼豆图纸生成器', runtime: 'local', category: 'image', featured: false },
  { id: 'mirage-tank', title: '幻影坦克生成器', runtime: 'local', category: 'image', featured: false },
  { id: 'text-image', title: '字符画与长文分享图', runtime: 'local', category: 'image', featured: false },
  { id: 'screen-check', title: '屏幕坏点检测与可校准直尺', runtime: 'local', category: 'hardware', featured: false },
] as const;

beforeEach(() => {
  useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
});

describe('WP-5 工具注册与路由冒烟', () => {
  it('5 项工具均注册为 ready，运行模式 / 分类 / 精选标记正确且无重复 ID', () => {
    const ids = TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const spec of WP5_TOOLS) {
      const tool = getToolById(spec.id);
      expect(tool, `缺少工具 ${spec.id}`).toBeDefined();
      expect(isReady(tool!)).toBe(true);
      expect(tool?.status).toBe('ready');
      expect(tool?.runtime).toBe(spec.runtime);
      expect(tool?.category).toBe(spec.category);
      expect(Boolean(tool?.featured)).toBe(spec.featured);
      expect(tool?.keywords.length).toBeGreaterThan(0);
      expect(tool?.description.length).toBeGreaterThan(0);
      expect(typeof tool?.loader).toBe('function');
    }
  });

  it('PDF 占位条目已被真实工具替换，不再落到 ComingSoon 占位组件', () => {
    const pdf = getToolById('pdf-toolbox');
    expect(pdf?.status).toBe('ready');
    expect(pdf?.runtime).toBe('wasm');
    expect(pdf?.featured).toBe(true);
    expect(pdf?.loader).not.toBe(getToolById('media-convert')?.loader);
    expect(pdf?.description).toContain('水印');
    expect(pdf?.keywords).toContain('pdf-lib');
  });

  it.each(WP5_TOOLS)('/tool/$id 懒加载并渲染：$title', async (spec) => {
    render(
      <MemoryRouter initialEntries={[`/tool/${spec.id}`]}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: spec.title })).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe(spec.id);
  });
});
