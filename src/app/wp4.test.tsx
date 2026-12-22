import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { TOOLS, getToolById, isReady } from '../registry/tools';
import { useAppStore } from '../shared/store';

/** WP-4：10 项文本 / 开发 / 计算工具，id 与 ToolLayout 标题一一对应。 */
const WP4_TOOLS = [
  { id: 'json-tool', title: 'JSON 格式化工具', category: 'text', featured: true },
  { id: 'markdown-preview', title: 'Markdown 实时预览', category: 'text', featured: false },
  { id: 'text-stats', title: '文本统计与整理', category: 'text', featured: false },
  { id: 'regex-tester', title: '正则表达式测试器', category: 'text', featured: false },
  { id: 'codec-hash', title: '编码与哈希工具', category: 'query', featured: false },
  { id: 'password-uuid', title: '密码与 UUID 生成器', category: 'daily', featured: false },
  { id: 'mortgage-calc', title: '房贷与提前还贷计算器', category: 'calc', featured: true },
  { id: 'unit-converter', title: '全能单位换算', category: 'calc', featured: false },
  { id: 'relative-calc', title: '中国亲戚称呼计算器', category: 'daily', featured: false },
  { id: 'rmb-uppercase', title: '人民币大写转换', category: 'calc', featured: false },
] as const;

beforeEach(() => {
  useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
});

describe('WP-4 工具注册与路由冒烟', () => {
  it('10 项工具均注册为 ready / local / 无重复 ID，精选标记正确', () => {
    const ids = TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const spec of WP4_TOOLS) {
      const tool = getToolById(spec.id);
      expect(tool, `缺少工具 ${spec.id}`).toBeDefined();
      expect(isReady(tool!)).toBe(true);
      expect(tool?.status).toBe('ready');
      expect(tool?.runtime).toBe('local');
      expect(tool?.category).toBe(spec.category);
      expect(Boolean(tool?.featured)).toBe(spec.featured);
      expect(tool?.keywords.length).toBeGreaterThan(0);
      expect(tool?.description.length).toBeGreaterThan(0);
      expect(typeof tool?.loader).toBe('function');
    }
  });

  it('WP-1 占位条目已被平滑替换：json-tool / mortgage-calc 均由真实工具接管', () => {
    expect(getToolById('json-tool')?.status).toBe('ready');
    expect(getToolById('json-tool')?.loader).not.toBe(
      getToolById('media-convert')?.loader,
    );
    expect(getToolById('mortgage-calc')?.status).toBe('ready');
    expect(getToolById('mortgage-calc')?.loader).not.toBe(
      getToolById('media-convert')?.loader,
    );
    // 不再注册规范目录名作为第二个 ID，避免重复卡片；改由 ToolPage 别名映射。
    expect(getToolById('json-studio')).toBeUndefined();
  });

  it.each(WP4_TOOLS)('/tool/$id 懒加载并渲染：$title', async (spec) => {
    render(
      <MemoryRouter initialEntries={[`/tool/${spec.id}`]}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: spec.title })).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe(spec.id);
  });

  it('/tool/json-studio 规范目录名别名映射到 json-tool', async () => {
    render(
      <MemoryRouter initialEntries={['/tool/json-studio']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'JSON 格式化工具' })).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe('json-tool');
  });
});
