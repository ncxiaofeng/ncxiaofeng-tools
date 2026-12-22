import { Code2, Copy, Download, Sparkles } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { copyText } from '../../shared/utils/clipboard';
import { buildStandaloneHtml, parseMarkdown, type InlineNode, type MdBlock } from './engine/markdown';

const SAMPLE_MARKDOWN = [
  '# Markdown 预览示例',
  '',
  '这是一个**安全**的 *本地* 渲染示例，支持 ~~删除线~~ 与 `行内代码`。',
  '',
  '## 功能列表',
  '',
  '- [x] GFM 任务列表',
  '- [ ] 待办事项',
  '- 普通列表项',
  '',
  '## GFM 表格',
  '',
  '| 工具 | 模式 | 状态 |',
  '| :--- | :---: | ---: |',
  '| JSON 工作台 | 本地 | 就绪 |',
  '| Markdown 预览 | 本地 | 就绪 |',
  '',
  '> 所有内容仅在浏览器本地处理，不会上传至任何服务器。',
  '',
  '---',
  '',
  '```ts',
  'const greet = (name: string) => `你好，${name}`;',
  '```',
  '',
  '[访问示例站点](https://example.com)',
  '',
  '<script>alert(\'这段脚本不会被渲染\')</script>',
].join('\n');

/** 递归把行内 AST 构建为 React 元素，全程不接触 innerHTML。 */
function renderInline(nodes: InlineNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-i${index}`;
    switch (node.type) {
      case 'text':
        return node.value;
      case 'code':
        return (
          <code
            key={key}
            className="rounded-[var(--radius-control)] bg-elevated px-1 py-0.5 font-mono text-[12px] text-ink"
          >
            {node.value}
          </code>
        );
      case 'strong':
        return <strong key={key} className="font-semibold text-ink">{renderInline(node.children, key)}</strong>;
      case 'em':
        return <em key={key} className="italic text-ink">{renderInline(node.children, key)}</em>;
      case 'del':
        return <del key={key} className="text-ink-faint">{renderInline(node.children, key)}</del>;
      case 'link':
        return (
          <a
            key={key}
            href={node.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline underline-offset-2 transition-natural hover:brightness-95"
          >
            {renderInline(node.children, key)}
          </a>
        );
      default:
        return null;
    }
  });
}

/** 递归把块级 AST 构建为 React 元素。 */
function renderBlocks(blocks: MdBlock[], keyPrefix: string): ReactNode[] {
  return blocks.map((block, index) => {
    const key = `${keyPrefix}-b${index}`;
    switch (block.type) {
      case 'heading': {
        const HeadingTag = `h${block.level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
        const size =
          block.level === 1
            ? 'text-[20px]'
            : block.level === 2
              ? 'text-[17px]'
              : block.level === 3
                ? 'text-[15px]'
                : 'text-[13px]';
        return (
          <HeadingTag key={key} className={`mt-5 mb-2 font-semibold tracking-tight text-ink first:mt-0 ${size}`}>
            {renderInline(block.children, key)}
          </HeadingTag>
        );
      }
      case 'paragraph':
        return (
          <p key={key} className="my-2 text-[13px] leading-relaxed text-ink-soft">
            {renderInline(block.children, key)}
          </p>
        );
      case 'code':
        return (
          <div key={key} className="my-3 overflow-hidden rounded-[var(--radius-control)] border border-line bg-elevated">
            {block.lang && (
              <div className="border-b border-line px-3 py-1.5 font-mono text-[11px] text-ink-faint">
                {block.lang}
              </div>
            )}
            <pre className="overflow-auto p-3 font-mono text-[12px] leading-relaxed text-ink">
              <code>{block.value}</code>
            </pre>
          </div>
        );
      case 'list': {
        const ListTag = block.ordered ? 'ol' : 'ul';
        return (
          <ListTag
            key={key}
            className={`my-2 flex flex-col gap-1 pl-5 text-[13px] leading-relaxed text-ink-soft ${
              block.ordered ? 'list-decimal' : 'list-disc'
            }`}
          >
            {block.items.map((item, itemIndex) => (
              <li key={`${key}-li${itemIndex}`} className="pl-1">
                {item.checked !== undefined && (
                  <input
                    type="checkbox"
                    checked={item.checked}
                    disabled
                    readOnly
                    className="mr-2 align-middle accent-[var(--accent)]"
                  />
                )}
                {renderInline(item.children, `${key}-li${itemIndex}`)}
              </li>
            ))}
          </ListTag>
        );
      }
      case 'table':
        return (
          <div key={key} className="my-3 overflow-x-auto rounded-[var(--radius-control)] border border-line">
            <table className="w-full border-collapse text-[12px]">
              <thead className="bg-elevated">
                <tr>
                  {block.headers.map((cell, cellIndex) => (
                    <th
                      key={`${key}-th${cellIndex}`}
                      className="border-b border-line px-3 py-2 text-left font-semibold text-ink"
                    >
                      {renderInline(cell, `${key}-th${cellIndex}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, rowIndex) => (
                  <tr key={`${key}-tr${rowIndex}`} className="border-b border-line last:border-0">
                    {row.map((cell, cellIndex) => (
                      <td key={`${key}-td${rowIndex}-${cellIndex}`} className="px-3 py-2 text-ink-soft">
                        {renderInline(cell, `${key}-td${rowIndex}-${cellIndex}`)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case 'blockquote':
        return (
          <blockquote
            key={key}
            className="my-3 border-l-2 border-accent bg-elevated px-4 py-2 text-[13px] text-ink-soft"
          >
            {renderBlocks(block.children, key)}
          </blockquote>
        );
      case 'hr':
        return <hr key={key} className="my-5 border-0 border-t border-line" />;
      default:
        return null;
    }
  });
}

export default function MarkdownPreview() {
  const [markdown, setMarkdown] = useState(SAMPLE_MARKDOWN);
  const [copied, setCopied] = useState<string | null>(null);

  const blocks = useMemo(() => parseMarkdown(markdown), [markdown]);
  const stats = useMemo(
    () => ({
      chars: markdown.length,
      lines: markdown.length === 0 ? 0 : markdown.split('\n').length,
    }),
    [markdown],
  );

  const handleCopy = async (text: string, label: string) => {
    const ok = await copyText(text);
    setCopied(ok ? label : null);
    window.setTimeout(() => setCopied(null), 1600);
  };

  const exportHtml = () => {
    const blob = new Blob([buildStandaloneHtml(markdown)], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'markdown-preview.html';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <ToolLayout
      toolId="markdown-preview"
      title="Markdown 实时预览"
      description="左右分屏即时预览，支持 GFM 表格与任务列表，安全无 XSS 并可导出独立 HTML"
      runtime="local"
      category="text"
      icon="FileText"
      layout="split"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="导出与复制">
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="sm"
              variant="primary"
              icon={<Download size={14} />}
              onClick={exportHtml}
            >
              导出 HTML
            </Button>
            <Button
              size="sm"
              icon={<Code2 size={14} />}
              onClick={() => handleCopy(buildStandaloneHtml(markdown), 'HTML')}
            >
              {copied === 'HTML' ? '已复制' : '复制 HTML'}
            </Button>
            <Button
              size="sm"
              icon={<Copy size={14} />}
              onClick={() => handleCopy(markdown, 'Markdown')}
            >
              {copied === 'Markdown' ? '已复制' : '复制 Markdown'}
            </Button>
            <Button
              size="sm"
              icon={<Sparkles size={14} />}
              onClick={() => setMarkdown(SAMPLE_MARKDOWN)}
            >
              示例
            </Button>
          </div>
        </PanelSection>

        <PanelSection title="统计" hint="Markdown 源文本">
          <dl className="grid grid-cols-2 gap-2 text-[12px]">
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated px-2 py-2">
              <dt className="text-ink-faint">字符</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-ink">{stats.chars}</dd>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated px-2 py-2">
              <dt className="text-ink-faint">行数</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-ink">{stats.lines}</dd>
            </div>
          </dl>
        </PanelSection>

        <PanelSection title="安全渲染">
          <p className="text-[12px] leading-relaxed text-ink-faint">
            原始 HTML 一律转义为文本；链接仅允许 http / https / mailto；预览由 React 元素递归构建，不使用
            dangerouslySetInnerHTML。
          </p>
        </PanelSection>
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <section className="surface-card flex min-w-0 flex-col rounded-[var(--radius-card)] p-4">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">Markdown 源码</h2>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">{stats.lines} 行</span>
          </div>
          <textarea
            aria-label="Markdown 源码"
            spellCheck={false}
            value={markdown}
            onChange={(event) => setMarkdown(event.target.value)}
            className="min-h-96 w-full flex-1 resize-y rounded-[var(--radius-control)] border border-line bg-canvas p-3 font-mono text-[12px] leading-relaxed text-ink outline-none transition-natural focus:border-line-strong"
            placeholder="在此输入 Markdown…"
          />
        </section>

        <section className="surface-card flex min-w-0 flex-col rounded-[var(--radius-card)] p-4">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">实时预览</h2>
            <span className="font-mono text-[11px] text-ink-faint">安全渲染</span>
          </div>
          <div className="min-h-96 flex-1 overflow-auto rounded-[var(--radius-control)] border border-line bg-canvas p-4">
            {blocks.length > 0 ? renderBlocks(blocks, 'md') : (
              <p className="text-[12px] text-ink-faint">暂无内容</p>
            )}
          </div>
        </section>
      </div>
    </ToolLayout>
  );
}
