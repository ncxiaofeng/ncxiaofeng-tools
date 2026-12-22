import { describe, expect, it } from 'vitest';
import { searchTools, SEARCH_WEIGHTS, toPinyinInitials } from './search';
import { TOOLS } from './tools';
import type { ToolMeta } from './types';

const makeTool = (id: string, name: string, extras: Partial<ToolMeta> = {}): ToolMeta => ({
  id,
  name,
  description: `${name} 描述`,
  category: 'image',
  keywords: [],
  runtime: 'local',
  icon: 'Wrench',
  loader: () => Promise.resolve({ default: () => null }),
  ...extras,
});

describe('searchTools', () => {
  it('空查询返回默认排序，精选工具优先', () => {
    const result = searchTools('', TOOLS);
    expect(result).toHaveLength(TOOLS.length);
    expect(result[0]?.id).toBe('exif-frame');
  });

  it('英文检索大小写无关', () => {
    expect(searchTools('EXIF', TOOLS)[0]?.id).toBe('exif-frame');
    expect(searchTools('exif', TOOLS)[0]?.id).toBe('exif-frame');
  });

  it('支持中文与拼音首字母', () => {
    expect(searchTools('水印', TOOLS).map((tool) => tool.id)).toContain('exif-frame');
    expect(searchTools('sy', TOOLS).map((tool) => tool.id)).toContain('exif-frame');
  });

  it('支持英文缩写', () => {
    expect(searchTools('json', TOOLS).map((tool) => tool.id)).toContain('json-tool');
    expect(searchTools('pdf', TOOLS).map((tool) => tool.id)).toContain('pdf-toolbox');
    expect(searchTools('qr', TOOLS).map((tool) => tool.id)).toContain('qr-tool');
  });

  it('多词项按 AND 匹配', () => {
    expect(searchTools('exif 水印', TOOLS).map((tool) => tool.id)).toContain('exif-frame');
    expect(searchTools('exif 压缩', TOOLS)).toHaveLength(0);
  });

  it('按 标题前缀 > 标题包含 > 关键词精确 > 关键词包含 > 描述包含 排序', () => {
    expect(SEARCH_WEIGHTS.titlePrefix).toBeGreaterThan(SEARCH_WEIGHTS.titleContains);
    expect(SEARCH_WEIGHTS.titleContains).toBeGreaterThan(SEARCH_WEIGHTS.keywordExact);
    expect(SEARCH_WEIGHTS.keywordExact).toBeGreaterThan(SEARCH_WEIGHTS.keywordContains);
    expect(SEARCH_WEIGHTS.keywordContains).toBeGreaterThan(SEARCH_WEIGHTS.descriptionContains);

    const tools = [
      makeTool('desc', '其他工具', { description: '这是一个 json 描述' }),
      makeTool('kw-contains', '高级工具', { keywords: ['json工具'] }),
      makeTool('kw-exact', '数据工具', { keywords: ['json'] }),
      makeTool('title-contains', '高级 JSON 工具'),
      makeTool('title-prefix', 'JSON 格式化'),
    ];
    expect(searchTools('json', tools).map((tool) => tool.id)).toEqual([
      'title-prefix',
      'title-contains',
      'kw-exact',
      'kw-contains',
      'desc',
    ]);
  });

  it('动态拼音首字母只提取中文字符', () => {
    expect(toPinyinInitials('摄影外框水印')).toBe('sywksy');
  });

  it('纯函数：不修改传入的工具数组', () => {
    const before = [...TOOLS];
    searchTools('exif', TOOLS);
    expect(TOOLS).toEqual(before);
  });
});
