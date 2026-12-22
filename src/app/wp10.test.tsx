import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import App from '../App';
import { TOOLS, getToolById, isReady } from '../registry/tools';
import { useAppStore } from '../shared/store';

/** WP-10：2 项纯前端 BYOK AI 工具注册、路由冒烟与安全静态检查。 */
const WP10_TOOLS = [
  {
    id: 'ai-ocr',
    title: 'AI 识图 OCR 与表格提取',
    category: 'image',
    featured: true,
    runtime: 'edge',
    fun: false,
  },
  {
    id: 'ai-writer',
    title: 'AI 文本工坊',
    category: 'text',
    featured: false,
    runtime: 'edge',
    fun: true,
  },
] as const;

const AI_SOURCE_FILES = [
  'src/shared/ai/providers.ts',
  'src/shared/ai/config.ts',
  'src/shared/ai/client.ts',
  'src/shared/ai/AiConfigCard.tsx',
  'src/tools/ai-ocr/index.tsx',
  'src/tools/ai-ocr/engine/prompts.ts',
  'src/tools/ai-writer/index.tsx',
  'src/tools/ai-writer/engine/prompts.ts',
  'src/tools/ai-writer/engine/regex.ts',
];

function readSource(relative: string): string {
  return readFileSync(resolve(process.cwd(), relative), 'utf8');
}

beforeEach(() => {
  useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
});

describe('WP-10 工具注册', () => {
  it('ai-ocr / ai-writer 注册为 edge + ready，分类、精选与趣味标签正确', () => {
    const ids = TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const spec of WP10_TOOLS) {
      const tool = getToolById(spec.id);
      expect(tool, `缺少工具 ${spec.id}`).toBeDefined();
      expect(tool?.name).toBe(spec.title);
      expect(tool?.category).toBe(spec.category);
      expect(tool?.runtime).toBe(spec.runtime);
      expect(tool?.status).toBe('ready');
      expect(isReady(tool!)).toBe(true);
      expect(Boolean(tool?.featured)).toBe(spec.featured);
      expect(Boolean(tool?.tags?.includes('fun'))).toBe(spec.fun);
      expect(tool?.keywords.length).toBeGreaterThan(0);
      expect(tool?.description.length).toBeGreaterThan(0);
      expect(typeof tool?.loader).toBe('function');
    }
    expect(TOOLS.filter((tool) => tool.id === 'ai-ocr' || tool.id === 'ai-writer')).toHaveLength(2);
  });

  it('两个工具各自具备独立懒加载入口', () => {
    const ocr = getToolById('ai-ocr')?.loader;
    const writer = getToolById('ai-writer')?.loader;
    expect(typeof ocr).toBe('function');
    expect(typeof writer).toBe('function');
    expect(ocr).not.toBe(writer);
  });

  it('内置智谱免费档预设，无硬编码真实 Key，且不含被禁用的服务商引用', () => {
    const providers = readSource('src/shared/ai/providers.ts');
    expect(providers).toContain('https://open.bigmodel.cn/api/paas/v4');
    expect(providers).toContain('glm-4.7-flash');
    expect(providers).toContain('glm-4.6v-flash');
    expect(providers).toContain('http://localhost:11434/v1');
    expect(providers).toContain('zhipu-free-text');
    expect(providers).toContain('zhipu-free-vision');
    expect(providers).toContain('ollama-local');
    expect(providers).toContain('custom');

    const allSource = AI_SOURCE_FILES.map(readSource).join('\n');
    // 严禁接入被排除的服务商与硬编码长 Key。
    expect(allSource).not.toMatch(/bailian|dashscope|aliyuncs/i);
    expect(allSource).not.toMatch(/sk-[A-Za-z0-9_-]{16,}/);
  });

  it('备份引擎显式排除 AI 配置键（静态与行为双重约束）', () => {
    const backupSource = readSource('src/tools/data-backup/engine/backup.ts');
    expect(backupSource).toContain('AI_CONFIG_STORAGE_KEY');
    expect(backupSource).toContain('BACKUP_EXCLUDED_KEYS');
    expect(backupSource).toMatch(/isFengToolsStorageKey[\s\S]*?return false/);
  });
});

describe('WP-10 路由冒烟', () => {
  it('/tool/ai-ocr 懒加载并渲染：模式切换与内联配置卡', async () => {
    render(
      <MemoryRouter initialEntries={['/tool/ai-ocr']}>
        <App />
      </MemoryRouter>,
    );
    expect(
      await screen.findByRole('heading', { name: 'AI 识图 OCR 与表格提取' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '纯文本 OCR' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: '表格转 Markdown' }));
    expect(screen.getByText(/识别表格行列并转换为 GitHub Flavored Markdown/)).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe('ai-ocr');
    // 未配置 Key 时，右侧配置卡默认展开并展示免费获取引导。
    expect(screen.getByText('1 分钟免费获取智谱 Key')).toBeInTheDocument();
  });

  it('/tool/ai-writer 懒加载并渲染 4 模式切换', async () => {
    render(
      <MemoryRouter initialEntries={['/tool/ai-writer']}>
        <App />
      </MemoryRouter>,
    );
    expect(await screen.findByRole('heading', { name: 'AI 文本工坊' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '多语种翻译' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '长文核心摘要' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '藏头诗与对联' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '正则生成' })).toBeInTheDocument();
    expect(useAppStore.getState().recentTools[0]).toBe('ai-writer');
  });
});
