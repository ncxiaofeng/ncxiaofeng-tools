/**
 * 文本差异对比纯算法引擎：
 * - 行级 LCS Diff（含公共前后缀裁剪与大文本安全降级）
 * - 字符级（Unicode 码点）行内 Diff 高亮
 * - 并排对比（Side-by-Side）与行内对比（Unified）行构建
 * - 忽略空白、忽略大小写开关
 * - 标准 GNU Unified Patch 导出
 */

export interface DiffOptions {
  ignoreWhitespace?: boolean;
  ignoreCase?: boolean;
}

export type DiffLineType = 'equal' | 'add' | 'remove';

export interface DiffLine {
  type: DiffLineType;
  text: string;
  /** 原文本行号（1-based）；新增行为 null */
  oldLine: number | null;
  /** 新文本行号（1-based）；删除行为 null */
  newLine: number | null;
}

export interface InlineSegment {
  type: DiffLineType;
  text: string;
}

export interface SideBySideCell {
  lineNumber: number | null;
  text: string;
  segments?: InlineSegment[];
}

export interface SideBySideRow {
  type: 'equal' | 'modify' | 'add' | 'remove';
  left: SideBySideCell | null;
  right: SideBySideCell | null;
}

export interface UnifiedRow {
  type: DiffLineType;
  oldLine: number | null;
  newLine: number | null;
  text: string;
  segments?: InlineSegment[];
}

export interface DiffStats {
  added: number;
  removed: number;
  unchanged: number;
  oldLines: number;
  newLines: number;
}

export interface TextDiffResult {
  lines: DiffLine[];
  sideBySide: SideBySideRow[];
  unified: UnifiedRow[];
  stats: DiffStats;
  hasChanges: boolean;
}

/** 规范化换行符为 \n，避免 CRLF 与 LF 造成整段误判。 */
export function normalizeLineEndings(text: string): string {
  return text.replace(/\r\n?/g, '\n');
}

/** 切分文本为行数组；空字符串返回空数组（0 行）。 */
export function splitLines(text: string): string[] {
  if (text.length === 0) return [];
  return normalizeLineEndings(text).split('\n');
}

/** 根据对比选项生成用于等值判定的归一化键（不改动展示原文）。 */
export function normalizeForCompare(text: string, options: DiffOptions = {}): string {
  let out = text;
  if (options.ignoreWhitespace) {
    out = out.trim().replace(/\s+/g, ' ');
  }
  if (options.ignoreCase) {
    out = out.toLowerCase();
  }
  return out;
}

/** 通用序列 LCS 回溯（带首尾公共前后缀裁剪，兼顾速度与精度）。 */
function computeSequenceDiff<T>(
  left: readonly T[],
  right: readonly T[],
  keyOf: (item: T) => string,
  maxDpCells = 2_000_000,
): Array<{ type: DiffLineType; leftIndex?: number; rightIndex?: number }> {
  const m = left.length;
  const n = right.length;
  if (m === 0 && n === 0) return [];

  const leftKeys = left.map(keyOf);
  const rightKeys = right.map(keyOf);

  // 裁剪公共前缀
  let prefix = 0;
  while (prefix < m && prefix < n && leftKeys[prefix] === rightKeys[prefix]) {
    prefix += 1;
  }

  // 裁剪公共后缀
  let suffix = 0;
  while (
    suffix < m - prefix &&
    suffix < n - prefix &&
    leftKeys[m - 1 - suffix] === rightKeys[n - 1 - suffix]
  ) {
    suffix += 1;
  }

  const ops: Array<{ type: DiffLineType; leftIndex?: number; rightIndex?: number }> = [];
  for (let i = 0; i < prefix; i += 1) {
    ops.push({ type: 'equal', leftIndex: i, rightIndex: i });
  }

  const midM = m - prefix - suffix;
  const midN = n - prefix - suffix;

  if (midM === 0) {
    for (let j = 0; j < midN; j += 1) {
      ops.push({ type: 'add', rightIndex: prefix + j });
    }
  } else if (midN === 0) {
    for (let i = 0; i < midM; i += 1) {
      ops.push({ type: 'remove', leftIndex: prefix + i });
    }
  } else if (midM * midN <= maxDpCells) {
    // 标准 LCS 动态规划表（使用 Uint32Array 一维平铺，极大降低内存与 GC 压力）
    const cols = midN + 1;
    const dp = new Uint32Array((midM + 1) * cols);

    for (let i = midM - 1; i >= 0; i -= 1) {
      const rowOffset = i * cols;
      const nextRowOffset = (i + 1) * cols;
      const lk = leftKeys[prefix + i];
      for (let j = midN - 1; j >= 0; j -= 1) {
        if (lk === rightKeys[prefix + j]) {
          dp[rowOffset + j] = dp[nextRowOffset + j + 1]! + 1;
        } else {
          const down = dp[nextRowOffset + j]!;
          const rightVal = dp[rowOffset + j + 1]!;
          dp[rowOffset + j] = down >= rightVal ? down : rightVal;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < midM && j < midN) {
      if (leftKeys[prefix + i] === rightKeys[prefix + j]) {
        ops.push({ type: 'equal', leftIndex: prefix + i, rightIndex: prefix + j });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * cols + j]! >= dp[i * cols + j + 1]!) {
        ops.push({ type: 'remove', leftIndex: prefix + i });
        i += 1;
      } else {
        ops.push({ type: 'add', rightIndex: prefix + j });
        j += 1;
      }
    }
    while (i < midM) {
      ops.push({ type: 'remove', leftIndex: prefix + i });
      i += 1;
    }
    while (j < midN) {
      ops.push({ type: 'add', rightIndex: prefix + j });
      j += 1;
    }
  } else {
    // 超大改动段安全降级：按唯一行锚点快速对齐，避免浏览器内存溢出
    const rightPositions = new Map<string, number[]>();
    for (let j = 0; j < midN; j += 1) {
      const key = rightKeys[prefix + j]!;
      const list = rightPositions.get(key);
      if (list) list.push(j);
      else rightPositions.set(key, [j]);
    }
    let curJ = 0;
    for (let i = 0; i < midM; i += 1) {
      const positions = rightPositions.get(leftKeys[prefix + i]!);
      const matchJ = positions?.find((pos) => pos >= curJ);
      if (matchJ !== undefined && matchJ - curJ <= 200) {
        while (curJ < matchJ) {
          ops.push({ type: 'add', rightIndex: prefix + curJ });
          curJ += 1;
        }
        ops.push({ type: 'equal', leftIndex: prefix + i, rightIndex: prefix + curJ });
        curJ += 1;
      } else {
        ops.push({ type: 'remove', leftIndex: prefix + i });
      }
    }
    while (curJ < midN) {
      ops.push({ type: 'add', rightIndex: prefix + curJ });
      curJ += 1;
    }
  }

  for (let k = 0; k < suffix; k += 1) {
    ops.push({
      type: 'equal',
      leftIndex: m - suffix + k,
      rightIndex: n - suffix + k,
    });
  }

  return ops;
}

/** 行级差异计算（LCS）。 */
export function diffLines(
  oldText: string,
  newText: string,
  options: DiffOptions = {},
): DiffLine[] {
  const left = splitLines(oldText);
  const right = splitLines(newText);
  const ops = computeSequenceDiff(left, right, (line) => normalizeForCompare(line, options));

  return ops.map((op) => {
    if (op.type === 'equal') {
      const li = op.leftIndex!;
      const ri = op.rightIndex!;
      return {
        type: 'equal',
        text: right[ri]!,
        oldLine: li + 1,
        newLine: ri + 1,
      };
    }
    if (op.type === 'remove') {
      const li = op.leftIndex!;
      return {
        type: 'remove',
        text: left[li]!,
        oldLine: li + 1,
        newLine: null,
      };
    }
    const ri = op.rightIndex!;
    return {
      type: 'add',
      text: right[ri]!,
      oldLine: null,
      newLine: ri + 1,
    };
  });
}

function mergeSegments(raw: InlineSegment[]): InlineSegment[] {
  const out: InlineSegment[] = [];
  for (const seg of raw) {
    if (!seg.text) continue;
    const prev = out[out.length - 1];
    if (prev && prev.type === seg.type) {
      prev.text += seg.text;
    } else {
      out.push({ type: seg.type, text: seg.text });
    }
  }
  return out;
}

/** 字符级（按 Unicode 码点）行内差异，分别返回旧行片段与新行片段。 */
export function diffInlineChars(
  oldLine: string,
  newLine: string,
  options: DiffOptions = {},
): { leftSegments: InlineSegment[]; rightSegments: InlineSegment[] } {
  // 对超长单行做保护，避免字符级 O(M*N) 卡顿
  const MAX_CHAR_LEN = 1200;
  const leftChars = Array.from(oldLine);
  const rightChars = Array.from(newLine);

  if (leftChars.length > MAX_CHAR_LEN || rightChars.length > MAX_CHAR_LEN) {
    return {
      leftSegments: oldLine ? [{ type: 'remove', text: oldLine }] : [],
      rightSegments: newLine ? [{ type: 'add', text: newLine }] : [],
    };
  }

  const keyOf = (ch: string) => {
    if (options.ignoreCase) return ch.toLowerCase();
    return ch;
  };

  const ops = computeSequenceDiff(leftChars, rightChars, keyOf, 1_500_000);
  const leftRaw: InlineSegment[] = [];
  const rightRaw: InlineSegment[] = [];

  for (const op of ops) {
    if (op.type === 'equal') {
      leftRaw.push({ type: 'equal', text: leftChars[op.leftIndex!]! });
      rightRaw.push({ type: 'equal', text: rightChars[op.rightIndex!]! });
    } else if (op.type === 'remove') {
      leftRaw.push({ type: 'remove', text: leftChars[op.leftIndex!]! });
    } else {
      rightRaw.push({ type: 'add', text: rightChars[op.rightIndex!]! });
    }
  }

  return {
    leftSegments: mergeSegments(leftRaw),
    rightSegments: mergeSegments(rightRaw),
  };
}

/**
 * 完整文本差异分析：同时产出原始行列表、并排对比行、行内对比行（含字符级高亮）和统计信息。
 */
export function computeTextDiff(
  oldText: string,
  newText: string,
  options: DiffOptions = {},
): TextDiffResult {
  const leftRaw = splitLines(oldText);
  const rightRaw = splitLines(newText);
  const lines = diffLines(oldText, newText, options);

  const sideBySide: SideBySideRow[] = [];
  const unified: UnifiedRow[] = [];

  let added = 0;
  let removed = 0;
  let unchanged = 0;

  let index = 0;
  while (index < lines.length) {
    const line = lines[index]!;
    if (line.type === 'equal') {
      unchanged += 1;
      const oldOrigin = line.oldLine !== null ? (leftRaw[line.oldLine - 1] ?? line.text) : line.text;
      sideBySide.push({
        type: 'equal',
        left: { lineNumber: line.oldLine, text: oldOrigin },
        right: { lineNumber: line.newLine, text: line.text },
      });
      unified.push({
        type: 'equal',
        oldLine: line.oldLine,
        newLine: line.newLine,
        text: line.text,
      });
      index += 1;
      continue;
    }

    // 收集连续变更块中的删除行与新增行，便于成对执行字符级高亮
    const removeBlock: DiffLine[] = [];
    const addBlock: DiffLine[] = [];
    while (index < lines.length && lines[index]!.type !== 'equal') {
      const current = lines[index]!;
      if (current.type === 'remove') {
        removeBlock.push(current);
        removed += 1;
      } else {
        addBlock.push(current);
        added += 1;
      }
      index += 1;
    }

    const pairCount = Math.min(removeBlock.length, addBlock.length);
    const maxCount = Math.max(removeBlock.length, addBlock.length);

    const pairedLeftSegs: Array<InlineSegment[] | undefined> = [];
    const pairedRightSegs: Array<InlineSegment[] | undefined> = [];

    for (let k = 0; k < pairCount; k += 1) {
      const inline = diffInlineChars(removeBlock[k]!.text, addBlock[k]!.text, options);
      pairedLeftSegs[k] = inline.leftSegments;
      pairedRightSegs[k] = inline.rightSegments;
    }

    for (let k = 0; k < maxCount; k += 1) {
      const rem = removeBlock[k];
      const add = addBlock[k];
      if (rem && add) {
        sideBySide.push({
          type: 'modify',
          left: { lineNumber: rem.oldLine, text: rem.text, segments: pairedLeftSegs[k] },
          right: { lineNumber: add.newLine, text: add.text, segments: pairedRightSegs[k] },
        });
      } else if (rem) {
        sideBySide.push({
          type: 'remove',
          left: { lineNumber: rem.oldLine, text: rem.text },
          right: null,
        });
      } else if (add) {
        sideBySide.push({
          type: 'add',
          left: null,
          right: { lineNumber: add.newLine, text: add.text },
        });
      }
    }

    for (let k = 0; k < removeBlock.length; k += 1) {
      const rem = removeBlock[k]!;
      unified.push({
        type: 'remove',
        oldLine: rem.oldLine,
        newLine: null,
        text: rem.text,
        segments: pairedLeftSegs[k],
      });
    }
    for (let k = 0; k < addBlock.length; k += 1) {
      const add = addBlock[k]!;
      unified.push({
        type: 'add',
        oldLine: null,
        newLine: add.newLine,
        text: add.text,
        segments: pairedRightSegs[k],
      });
    }
  }

  return {
    lines,
    sideBySide,
    unified,
    stats: {
      added,
      removed,
      unchanged,
      oldLines: leftRaw.length,
      newLines: rightRaw.length,
    },
    hasChanges: added > 0 || removed > 0,
  };
}

export interface UnifiedPatchOptions extends DiffOptions {
  oldLabel?: string;
  newLabel?: string;
  contextLines?: number;
}

/**
 * 生成标准 GNU Unified Patch 格式补丁。
 * 若两份文本无任何差异，返回空字符串。
 */
export function generateUnifiedPatch(
  oldText: string,
  newText: string,
  options: UnifiedPatchOptions = {},
): string {
  const {
    oldLabel = 'a/original.txt',
    newLabel = 'b/modified.txt',
    contextLines = 3,
    ignoreWhitespace,
    ignoreCase,
  } = options;

  const lines = diffLines(oldText, newText, { ignoreWhitespace, ignoreCase });
  const hasChange = lines.some((line) => line.type !== 'equal');
  if (!hasChange) return '';

  const ctx = Math.max(0, Math.floor(contextLines));
  const changeIndices: number[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i]!.type !== 'equal') changeIndices.push(i);
  }

  // 将邻近变更聚合成 hunk 区间
  const ranges: Array<{ start: number; end: number }> = [];
  for (const idx of changeIndices) {
    const start = Math.max(0, idx - ctx);
    const end = Math.min(lines.length - 1, idx + ctx);
    const last = ranges[ranges.length - 1];
    if (last && start <= last.end + 1) {
      last.end = Math.max(last.end, end);
    } else {
      ranges.push({ start, end });
    }
  }

  const output: string[] = [`--- ${oldLabel}`, `+++ ${newLabel}`];

  for (const range of ranges) {
    const slice = lines.slice(range.start, range.end + 1);
    const oldLinesInHunk = slice.filter((l) => l.type !== 'add');
    const newLinesInHunk = slice.filter((l) => l.type !== 'remove');

    const oldCount = oldLinesInHunk.length;
    const newCount = newLinesInHunk.length;

    const oldStart =
      oldCount === 0
        ? Math.max(0, (slice[0]?.newLine ?? 1) - 1)
        : (oldLinesInHunk[0]!.oldLine ?? 1);
    const newStart =
      newCount === 0
        ? Math.max(0, (slice[0]?.oldLine ?? 1) - 1)
        : (newLinesInHunk[0]!.newLine ?? 1);

    const oldRange = oldCount === 1 ? `${oldStart}` : `${oldStart},${oldCount}`;
    const newRange = newCount === 1 ? `${newStart}` : `${newStart},${newCount}`;
    output.push(`@@ -${oldRange} +${newRange} @@`);

    for (const item of slice) {
      const prefix = item.type === 'add' ? '+' : item.type === 'remove' ? '-' : ' ';
      output.push(`${prefix}${item.text}`);
    }
  }

  return `${output.join('\n')}\n`;
}

export const SAMPLE_OLD_TEXT = `# FengTools 发布清单
version = 1.4.0
mode = "production"
cache_ttl = 300

[features]
offline_first = true
telemetry = false
tools_count = 53
`;

export const SAMPLE_NEW_TEXT = `# FengTools 发布清单
version = 1.5.0
mode = "production"
cache_ttl = 600
compression = "brotli"

[features]
offline_first = true
tools_count = 59
zero_upload = true
`;
