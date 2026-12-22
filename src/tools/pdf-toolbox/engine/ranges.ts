/**
 * 页码范围表达式解析器（纯函数，可脱离 DOM 单测）。
 *
 * 语法：`1-3, 5, 8-10`（支持中文逗号、全角/半角连接符）。
 * 规则：
 * - 页码从 1 开始，必须为安全整数；
 * - 单页与区间均可，区间必须 `start <= end`；
 * - 任何片段越界、倒序、为空或包含非法字符都会抛出中文错误；
 * - 重叠页码按首次出现的顺序去重（保序）。
 */

export class PageRangeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PageRangeError';
  }
}

const SEGMENT_PATTERN = /^(\d+)(?:\s*[-–—~]\s*(\d+))?$/;

function assertBoundary(page: number, totalPages: number, segment: string): void {
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new PageRangeError(`页码必须从 1 开始的正整数：${segment}`);
  }
  if (page > totalPages) {
    throw new PageRangeError(`页码越界：${page}（文档共 ${totalPages} 页）`);
  }
}

export function parsePageRanges(expr: string, totalPages: number): number[] {
  if (!Number.isSafeInteger(totalPages) || totalPages < 1) {
    throw new PageRangeError('文档总页数必须为正整数');
  }

  const source = expr.trim();
  if (!source) throw new PageRangeError('请输入页码范围，例如 1-3, 5, 8-10');

  const pages: number[] = [];
  const seen = new Set<number>();

  for (const rawSegment of source.split(/[,，]/)) {
    const segment = rawSegment.trim();
    if (!segment) throw new PageRangeError('页码范围中存在空片段，请检查逗号');

    const match = SEGMENT_PATTERN.exec(segment);
    if (!match) throw new PageRangeError(`无法识别的页码片段：「${segment}」`);

    const start = Number(match[1]);
    const end = match[2] === undefined ? start : Number(match[2]);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end)) {
      throw new PageRangeError(`页码过大：${segment}`);
    }

    assertBoundary(start, totalPages, segment);
    assertBoundary(end, totalPages, segment);
    if (start > end) {
      throw new PageRangeError(`区间起点不能大于终点：「${segment}」`);
    }

    for (let page = start; page <= end; page += 1) {
      if (!seen.has(page)) {
        seen.add(page);
        pages.push(page);
      }
    }
  }

  return pages;
}

/** 将页码数组压缩为易读表达式（连续页码合并为区间）。 */
export function formatPageRanges(pages: readonly number[]): string {
  if (pages.length === 0) return '';
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const parts: string[] = [];
  let start = sorted[0]!;
  let previous = start;

  const flush = () => {
    parts.push(start === previous ? `${start}` : `${start}-${previous}`);
  };

  for (let index = 1; index < sorted.length; index += 1) {
    const current = sorted[index]!;
    if (current === previous + 1) {
      previous = current;
      continue;
    }
    flush();
    start = current;
    previous = current;
  }
  flush();
  return parts.join(', ');
}
