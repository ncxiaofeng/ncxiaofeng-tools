import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { TOOLS, getToolById, isReady } from '../registry/tools';
import { useAppStore } from '../shared/store';

const WP3_TOOLS = [
  { id: 'image-compress', title: '高保真图片压缩与格式转换', runtime: 'wasm', featured: true },
  { id: 'image-editor', title: '图片裁剪、旋转与调色', runtime: 'local', featured: false },
  { id: 'grid-split', title: '九宫格与多宫格切图', runtime: 'local', featured: false },
  { id: 'image-stitch', title: '长图与多图拼接', runtime: 'local', featured: false },
  { id: 'exif-cleaner', title: 'EXIF 查看与无损抹除', runtime: 'local', featured: false },
  { id: 'qr-tool', title: '二维码生成与识别', runtime: 'local', featured: false },
  { id: 'color-palette', title: '图片取色与中日传统色库', runtime: 'local', featured: false },
] as const;

beforeEach(() => {
  useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
});

describe('WP-3 工具注册与路由冒烟', () => {
  it('7 项工具均注册为 ready、运行模式与精选标记正确、无重复 ID', () => {
    const ids = TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const spec of WP3_TOOLS) {
      const tool = getToolById(spec.id);
      expect(tool, `缺少工具 ${spec.id}`).toBeDefined();
      expect(isReady(tool!)).toBe(true);
      expect(tool?.status).toBe('ready');
      expect(tool?.runtime).toBe(spec.runtime);
      expect(Boolean(tool?.featured)).toBe(spec.featured);
      expect(tool?.keywords.length).toBeGreaterThan(0);
      expect(typeof tool?.loader).toBe('function');
    }
    expect(getToolById('qr-tool')?.keywords).toContain('qrcode-studio');
  });

  it.each(WP3_TOOLS)('/tool/$id 懒加载并渲染：$title', async (spec) => {
    render(
      <MemoryRouter initialEntries={[`/tool/${spec.id}`]}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: spec.title })).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe(spec.id);
  });

  it('/tool/qrcode-studio 别名平滑映射到二维码工具', async () => {
    render(
      <MemoryRouter initialEntries={['/tool/qrcode-studio']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: '二维码生成与识别' })).toBeInTheDocument();
  });
});
