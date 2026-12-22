import { describe, expect, it } from 'vitest';
import { buildStandaloneHtml, parseMarkdown, renderMarkdownHtml, type InlineNode } from './markdown';

function textOf(nodes: InlineNode[]): string {
  return nodes.map((node) => (node.type === 'text' ? node.value : '')).join('');
}

describe('markdown-preview 块级解析', () => {
  it('解析标题、段落与围栏代码块', () => {
    const blocks = parseMarkdown('# 标题\n\n正文一段。\n\n```ts\nconst a = 1;\n```');
    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toEqual({ type: 'heading', level: 1, children: [{ type: 'text', value: '标题' }] });
    expect(blocks[1]).toEqual({ type: 'paragraph', children: [{ type: 'text', value: '正文一段。' }] });
    expect(blocks[2]).toEqual({ type: 'code', lang: 'ts', value: 'const a = 1;' });
  });

  it('解析 1–6 级标题', () => {
    const blocks = parseMarkdown('## 二级\n\n###### 六级');
    expect(blocks[0]).toMatchObject({ type: 'heading', level: 2 });
    expect(blocks[1]).toMatchObject({ type: 'heading', level: 6 });
  });

  it('解析 GFM 表格与对齐行', () => {
    const blocks = parseMarkdown('| 名称 | 值 |\n| :--- | ---: |\n| A | 1 |\n| B | 2 |');
    expect(blocks).toHaveLength(1);
    const table = blocks[0]!;
    expect(table.type).toBe('table');
    if (table.type === 'table') {
      expect(table.headers.map(textOf)).toEqual(['名称', '值']);
      expect(table.rows).toHaveLength(2);
      expect(table.rows.map((row) => row.map(textOf))).toEqual([
        ['A', '1'],
        ['B', '2'],
      ]);
    }
  });

  it('解析 GFM 任务列表与普通有序列表', () => {
    const tasks = parseMarkdown('- [x] 完成\n- [ ] 待办\n- 普通项');
    expect(tasks).toHaveLength(1);
    const list = tasks[0]!;
    if (list.type === 'list') {
      expect(list.ordered).toBe(false);
      expect(list.items).toHaveLength(3);
      expect(list.items[0]!.checked).toBe(true);
      expect(list.items[1]!.checked).toBe(false);
      expect(list.items[2]!.checked).toBeUndefined();
    }

    const ordered = parseMarkdown('1. 第一\n2. 第二');
    expect(ordered[0]).toMatchObject({ type: 'list', ordered: true });
    if (ordered[0]!.type === 'list') {
      expect(ordered[0]!.items).toHaveLength(2);
      expect(ordered[0]!.items.every((item) => item.checked === undefined)).toBe(true);
    }
  });

  it('解析引用块与分隔线', () => {
    const blocks = parseMarkdown('> 引用内容\n\n---');
    expect(blocks[0]).toMatchObject({ type: 'blockquote' });
    expect(blocks[1]).toEqual({ type: 'hr' });
    if (blocks[0]!.type === 'blockquote') {
      expect(blocks[0]!.children[0]).toMatchObject({ type: 'paragraph' });
    }
  });

  it('解析结果确定，重复调用保持一致', () => {
    const src = '## 标题\n\n- [x] 项目\n\n| a | b |\n| --- | --- |\n| 1 | 2 |';
    expect(parseMarkdown(src)).toEqual(parseMarkdown(src));
  });
});

describe('markdown-preview 行内解析', () => {
  it('解析粗体、斜体、删除线、代码与链接', () => {
    const blocks = parseMarkdown('**粗体** _斜体_ ~~删除~~ `代码` [链接](https://example.com)');
    const paragraph = blocks[0]!;
    expect(paragraph.type).toBe('paragraph');
    if (paragraph.type === 'paragraph') {
      const types = paragraph.children.map((node) => node.type);
      expect(types).toContain('strong');
      expect(types).toContain('em');
      expect(types).toContain('del');
      expect(types).toContain('code');
      expect(types).toContain('link');
      const link = paragraph.children.find((node) => node.type === 'link');
      expect(link).toMatchObject({ type: 'link', href: 'https://example.com' });
      const code = paragraph.children.find((node) => node.type === 'code');
      expect(code).toEqual({ type: 'code', value: '代码' });
    }
  });

  it('javascript: 与 data: 链接被降级为纯文本节点', () => {
    for (const src of ['[点我](javascript:alert(1))', '[点我](data:text/html,<script>x</script>)']) {
      const blocks = parseMarkdown(src);
      const paragraph = blocks[0]!;
      expect(paragraph.type).toBe('paragraph');
      if (paragraph.type === 'paragraph') {
        expect(paragraph.children.some((node) => node.type === 'link')).toBe(false);
        expect(paragraph.children.every((node) => node.type === 'text')).toBe(true);
        expect(textOf(paragraph.children)).toBe(src);
      }
    }
  });

  it('mailTo 与 http 链接保留，相对路径降级为文本', () => {
    const blocks = parseMarkdown('[邮件](mailto:a@b.com) [站点](http://example.com) [相对](/local)');
    const paragraph = blocks[0]!;
    if (paragraph.type === 'paragraph') {
      const links = paragraph.children.filter((node) => node.type === 'link');
      expect(links).toHaveLength(2);
      expect(links.map((node) => (node.type === 'link' ? node.href : ''))).toEqual([
        'mailto:a@b.com',
        'http://example.com',
      ]);
      expect(textOf(paragraph.children)).toContain('[相对](/local)');
    }
  });
});

describe('markdown-preview 安全 HTML 渲染', () => {
  it('原始 <script> 被转义为字面文本，不产生真实标签', () => {
    const html = renderMarkdownHtml('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('</script>');
  });

  it('所有文本转义且不输出事件处理器', () => {
    const html = renderMarkdownHtml('**<img src=x onerror=alert(1)>** & "引号" \'单引号\'');
    expect(html).toContain('&lt;img');
    expect(html).toContain('&amp;');
    expect(html).toContain('&quot;');
    expect(html).toContain('&#39;');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('<script');
  });

  it('任务列表渲染为禁用复选框，链接带安全 rel', () => {
    const html = renderMarkdownHtml('- [x] 完成\n- [ ] 待办');
    expect(html).toContain('<input type="checkbox" disabled checked>');
    expect(html).toContain('<input type="checkbox" disabled>');
    const linkHtml = renderMarkdownHtml('[站点](https://example.com)');
    expect(linkHtml).toContain('target="_blank"');
    expect(linkHtml).toContain('rel="noopener noreferrer"');
  });
});

describe('markdown-preview 独立 HTML 导出', () => {
  it('生成完整文档、转义标题并包含深色模式样式', () => {
    const html = buildStandaloneHtml('# 标题', '测试 <页>');
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('<html lang="zh-CN">');
    expect(html).toContain('<title>测试 &lt;页&gt;</title>');
    expect(html).toContain('prefers-color-scheme: dark');
    expect(html).toContain('<h1>标题</h1>');
  });

  it('默认标题为 Markdown 预览', () => {
    expect(buildStandaloneHtml('正文')).toContain('<title>Markdown 预览</title>');
  });
});
