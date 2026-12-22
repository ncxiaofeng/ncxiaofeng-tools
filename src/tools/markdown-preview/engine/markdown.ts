/** Markdown 预览纯逻辑引擎：无 React / DOM 依赖，可在 Node 中直接单测。 */

export type InlineNode =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'em'; children: InlineNode[] }
  | { type: 'del'; children: InlineNode[] }
  | { type: 'link'; href: string; children: InlineNode[] };

export type MdBlock =
  | { type: 'heading'; level: number; children: InlineNode[] }
  | { type: 'paragraph'; children: InlineNode[] }
  | { type: 'code'; lang: string; value: string }
  | { type: 'list'; ordered: boolean; items: Array<{ children: InlineNode[]; checked?: boolean }> }
  | { type: 'table'; headers: InlineNode[][]; rows: InlineNode[][][] }
  | { type: 'blockquote'; children: MdBlock[] }
  | { type: 'hr' };

function isSafeHref(href: string): boolean {
  const normalized = href.trim().toLowerCase();
  return (
    normalized.startsWith('http://') ||
    normalized.startsWith('https://') ||
    normalized.startsWith('mailto:')
  );
}

function parseInline(src: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let buffer = '';
  let index = 0;

  const flush = () => {
    if (buffer.length > 0) {
      nodes.push({ type: 'text', value: buffer });
      buffer = '';
    }
  };

  while (index < src.length) {
    const rest = src.slice(index);

    // 行内代码：内部内容保持字面量，不再解析其它标记
    if (rest.startsWith('`')) {
      const end = src.indexOf('`', index + 1);
      if (end !== -1) {
        flush();
        nodes.push({ type: 'code', value: src.slice(index + 1, end) });
        index = end + 1;
        continue;
      }
    }

    // 链接：仅安全协议生成 link 节点，其余原样作为纯文本节点
    if (rest.startsWith('[')) {
      const closeBracket = src.indexOf(']', index + 1);
      if (closeBracket !== -1 && src[closeBracket + 1] === '(') {
        const closeParen = src.indexOf(')', closeBracket + 2);
        if (closeParen !== -1) {
          const label = src.slice(index + 1, closeBracket);
          const href = src.slice(closeBracket + 2, closeParen);
          if (isSafeHref(href)) {
            flush();
            nodes.push({ type: 'link', href, children: parseInline(label) });
          } else {
            flush();
            nodes.push({ type: 'text', value: src.slice(index, closeParen + 1) });
          }
          index = closeParen + 1;
          continue;
        }
      }
    }

    // 粗体
    if (rest.startsWith('**')) {
      const end = src.indexOf('**', index + 2);
      if (end !== -1 && end > index + 2) {
        flush();
        nodes.push({ type: 'strong', children: parseInline(src.slice(index + 2, end)) });
        index = end + 2;
        continue;
      }
    }

    // 删除线
    if (rest.startsWith('~~')) {
      const end = src.indexOf('~~', index + 2);
      if (end !== -1 && end > index + 2) {
        flush();
        nodes.push({ type: 'del', children: parseInline(src.slice(index + 2, end)) });
        index = end + 2;
        continue;
      }
    }

    // 斜体：单星号或单下划线
    const marker = rest[0]!;
    if (marker === '*' || marker === '_') {
      const end = src.indexOf(marker, index + 1);
      if (end !== -1 && end > index + 1) {
        flush();
        nodes.push({ type: 'em', children: parseInline(src.slice(index + 1, end)) });
        index = end + 1;
        continue;
      }
    }

    buffer += src[index]!;
    index += 1;
  }

  flush();
  return nodes;
}

function isAlignmentRow(line: string): boolean {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '').trim();
  if (!trimmed.includes('-')) return false;
  const cells = trimmed.split('|').map((cell) => cell.trim());
  return cells.length > 0 && cells.every((cell) => /^:?-+:?$/.test(cell));
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isBlockStart(line: string, lines: string[], index: number): boolean {
  const trimmed = line.trim();
  if (/^(`{3,}|~{3,})/.test(trimmed)) return true;
  if (/^#{1,6}\s+/.test(trimmed)) return true;
  if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) return true;
  if (/^>\s?/.test(trimmed)) return true;
  if (/^(\s*)([-*+]|\d+\.)\s+/.test(line)) return true;
  if (trimmed.includes('|') && index + 1 < lines.length && isAlignmentRow(lines[index + 1]!)) return true;
  return false;
}

const LIST_PATTERN = /^(\s*)([-*+]|\d+\.)\s+(.*)$/;
const TASK_PATTERN = /^\[([ xX])\]\s+(.*)$/;

export function parseMarkdown(src: string): MdBlock[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const blocks: MdBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index]!;
    const trimmed = line.trim();

    if (trimmed === '') {
      index += 1;
      continue;
    }

    // 围栏代码块
    const fenceMatch = /^(`{3,}|~{3,})\s*([^\s`]*)\s*$/.exec(trimmed);
    if (fenceMatch) {
      const marker = fenceMatch[1]![0]!;
      const closing = marker.repeat(3);
      const lang = fenceMatch[2] ?? '';
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length) {
        if (lines[index]!.trim().startsWith(closing)) {
          index += 1;
          break;
        }
        codeLines.push(lines[index]!);
        index += 1;
      }
      blocks.push({ type: 'code', lang, value: codeLines.join('\n') });
      continue;
    }

    // ATX 标题
    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1]!.length,
        children: parseInline(headingMatch[2]!),
      });
      index += 1;
      continue;
    }

    // 分隔线
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      index += 1;
      continue;
    }

    // 引用块（递归解析内部块）
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^>\s?/.test(lines[index]!.trim())) {
        quoteLines.push(lines[index]!.trim().replace(/^>\s?/, ''));
        index += 1;
      }
      blocks.push({ type: 'blockquote', children: parseMarkdown(quoteLines.join('\n')) });
      continue;
    }

    // GFM 表格
    if (trimmed.includes('|') && index + 1 < lines.length && isAlignmentRow(lines[index + 1]!)) {
      const headers = splitTableRow(trimmed);
      index += 2;
      const rows: InlineNode[][][] = [];
      while (index < lines.length) {
        const rowLine = lines[index]!.trim();
        if (rowLine === '' || !rowLine.includes('|')) break;
        rows.push(splitTableRow(rowLine).map(parseInline));
        index += 1;
      }
      blocks.push({
        type: 'table',
        headers: headers.map(parseInline),
        rows,
      });
      continue;
    }

    // 有序 / 无序列表（含 GFM 任务列表）
    const listMatch = LIST_PATTERN.exec(line);
    if (listMatch) {
      const ordered = /\d+\./.test(listMatch[2]!);
      const items: Array<{ children: InlineNode[]; checked?: boolean }> = [];
      while (index < lines.length) {
        const match = LIST_PATTERN.exec(lines[index]!);
        if (!match) break;
        if (/\d+\./.test(match[2]!) !== ordered) break;
        const content = match[3]!;
        const task = TASK_PATTERN.exec(content);
        if (task) {
          items.push({
            children: parseInline(task[2]!),
            checked: task[1]!.toLowerCase() === 'x',
          });
        } else {
          items.push({ children: parseInline(content) });
        }
        index += 1;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    // 段落：连续的非块起始行合并为一段
    const paragraphLines: string[] = [];
    while (index < lines.length) {
      const candidate = lines[index]!;
      const candidateTrimmed = candidate.trim();
      if (candidateTrimmed === '') break;
      if (isBlockStart(candidate, lines, index)) break;
      paragraphLines.push(candidateTrimmed);
      index += 1;
    }
    if (paragraphLines.length > 0) {
      blocks.push({ type: 'paragraph', children: parseInline(paragraphLines.join(' ')) });
    }
  }

  return blocks;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderInlineHtml(nodes: InlineNode[]): string {
  return nodes
    .map((node) => {
      switch (node.type) {
        case 'text':
          return escapeHtml(node.value);
        case 'code':
          return `<code>${escapeHtml(node.value)}</code>`;
        case 'strong':
          return `<strong>${renderInlineHtml(node.children)}</strong>`;
        case 'em':
          return `<em>${renderInlineHtml(node.children)}</em>`;
        case 'del':
          return `<del>${renderInlineHtml(node.children)}</del>`;
        case 'link':
          return `<a href="${escapeHtml(node.href)}" target="_blank" rel="noopener noreferrer">${renderInlineHtml(node.children)}</a>`;
      }
    })
    .join('');
}

function renderBlocksHtml(blocks: MdBlock[]): string {
  return blocks
    .map((block) => {
      switch (block.type) {
        case 'heading': {
          const level = Math.min(6, Math.max(1, block.level));
          return `<h${level}>${renderInlineHtml(block.children)}</h${level}>`;
        }
        case 'paragraph':
          return `<p>${renderInlineHtml(block.children)}</p>`;
        case 'code':
          return `<pre><code>${escapeHtml(block.value)}</code></pre>`;
        case 'list': {
          const tag = block.ordered ? 'ol' : 'ul';
          const items = block.items
            .map((item) => {
              const checkbox =
                item.checked === undefined
                  ? ''
                  : `<input type="checkbox" disabled${item.checked ? ' checked' : ''}>`;
              return `<li>${checkbox}${renderInlineHtml(item.children)}</li>`;
            })
            .join('');
          return `<${tag}>${items}</${tag}>`;
        }
        case 'table': {
          const headers = block.headers.map((cell) => `<th>${renderInlineHtml(cell)}</th>`).join('');
          const rows = block.rows
            .map((row) => `<tr>${row.map((cell) => `<td>${renderInlineHtml(cell)}</td>`).join('')}</tr>`)
            .join('');
          return `<table><thead><tr>${headers}</tr></thead><tbody>${rows}</tbody></table>`;
        }
        case 'blockquote':
          return `<blockquote>${renderBlocksHtml(block.children)}</blockquote>`;
        case 'hr':
          return '<hr>';
      }
    })
    .join('\n');
}

export function renderMarkdownHtml(src: string): string {
  return renderBlocksHtml(parseMarkdown(src));
}

const STANDALONE_CSS = `
:root { color-scheme: light dark; }
* { box-sizing: border-box; }
body {
  margin: 0 auto;
  padding: 32px 24px 64px;
  max-width: 860px;
  font-family: ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: 15px;
  line-height: 1.75;
  color: #111318;
  background: #fafaf9;
}
h1, h2, h3, h4, h5, h6 { line-height: 1.3; margin: 1.6em 0 0.6em; }
h1 { font-size: 2em; } h2 { font-size: 1.6em; } h3 { font-size: 1.3em; }
p { margin: 0.8em 0; }
a { color: #d93829; }
code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.9em;
  background: #f4f4f2;
  border-radius: 4px;
  padding: 0.1em 0.35em;
}
pre {
  background: #f4f4f2;
  border-radius: 8px;
  padding: 14px 16px;
  overflow: auto;
}
pre code { background: transparent; padding: 0; }
blockquote { margin: 1em 0; padding: 0.2em 1em; border-left: 3px solid #d93829; color: #5b616e; }
table { border-collapse: collapse; width: 100%; margin: 1em 0; }
th, td { border: 1px solid rgba(17, 19, 24, 0.12); padding: 6px 10px; text-align: left; }
th { background: #f4f4f2; }
hr { border: 0; border-top: 1px solid rgba(17, 19, 24, 0.12); margin: 2em 0; }
input[type="checkbox"] { margin-right: 0.4em; }
@media (prefers-color-scheme: dark) {
  body { color: #f3f4f6; background: #0b0d11; }
  a { color: #e5483b; }
  code, pre, th { background: #181d27; }
  blockquote { color: #9aa2b1; }
  th, td, hr { border-color: rgba(255, 255, 255, 0.14); }
}
`;

export function buildStandaloneHtml(src: string, title = 'Markdown 预览'): string {
  return [
    '<!DOCTYPE html>',
    '<html lang="zh-CN">',
    '<head>',
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    `<style>${STANDALONE_CSS}</style>`,
    '</head>',
    '<body>',
    renderMarkdownHtml(src),
    '</body>',
    '</html>',
  ].join('\n');
}
