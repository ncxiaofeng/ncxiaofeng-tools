import { describe, expect, it } from 'vitest';
import { CATEGORY_IDS } from './categories';
import { TOOLS, getToolById, isReady, toolsByCategory } from './tools';

describe('ToolRegistry', () => {
  it('工具 id 唯一', () => {
    const ids = TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('每个工具的 category / runtime / 必填字段合法', () => {
    for (const tool of TOOLS) {
      expect(CATEGORY_IDS).toContain(tool.category);
      expect(['local', 'wasm', 'edge']).toContain(tool.runtime);
      expect(tool.name.length).toBeGreaterThan(0);
      expect(tool.description.length).toBeGreaterThan(0);
      expect(tool.icon.length).toBeGreaterThan(0);
      expect(typeof tool.loader).toBe('function');
      expect(Array.isArray(tool.keywords)).toBe(true);
    }
  });

  it('exif-frame 标记为 featured / wasm / ready', () => {
    const tool = getToolById('exif-frame');
    expect(tool).toBeDefined();
    expect(tool?.featured).toBe(true);
    expect(tool?.runtime).toBe('wasm');
    expect(tool?.status).toBe('ready');
    expect(isReady(tool!)).toBe(true);
  });

  it('预置清晰的 coming-soon 路线图卡片', () => {
    const planned = TOOLS.filter((tool) => !isReady(tool));
    expect(planned.length).toBeGreaterThan(0);
    expect(planned.every((tool) => tool.status === 'coming-soon')).toBe(true);
  });

  it('覆盖全部 8 大分类', () => {
    expect(new Set(TOOLS.map((tool) => tool.category)).size).toBe(8);
  });

  it('getToolById 与 toolsByCategory 工作正常', () => {
    expect(getToolById('not-exist')).toBeUndefined();
    expect(toolsByCategory('image').map((tool) => tool.id)).toContain('exif-frame');
  });
});
