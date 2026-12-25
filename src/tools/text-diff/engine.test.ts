import { describe, expect, it } from 'vitest';
import {
  computeTextDiff,
  diffInlineChars,
  diffLines,
  generateUnifiedPatch,
  normalizeForCompare,
} from './engine';

describe('text-diff 纯算法引擎', () => {
  it('空文本与完全相同文本的边界处理', () => {
    const bothEmpty = computeTextDiff('', '');
    expect(bothEmpty.lines).toEqual([]);
    expect(bothEmpty.hasChanges).toBe(false);
    expect(bothEmpty.stats).toEqual({
      added: 0,
      removed: 0,
      unchanged: 0,
      oldLines: 0,
      newLines: 0,
    });
    expect(generateUnifiedPatch('', '')).toBe('');

    const onlyNew = computeTextDiff('', 'alpha\nbeta');
    expect(onlyNew.stats.added).toBe(2);
    expect(onlyNew.stats.removed).toBe(0);
    expect(onlyNew.hasChanges).toBe(true);

    const onlyOld = computeTextDiff('alpha\nbeta', '');
    expect(onlyOld.stats.removed).toBe(2);
    expect(onlyOld.stats.added).toBe(0);

    const same = computeTextDiff('line1\r\nline2', 'line1\nline2');
    expect(same.hasChanges).toBe(false);
    expect(same.stats.unchanged).toBe(2);
    expect(generateUnifiedPatch('line1\r\nline2', 'line1\nline2')).toBe('');
  });

  it('行级 LCS 准确识别新增、删除与未变行及行号', () => {
    const oldText = ['a', 'b', 'c', 'd'].join('\n');
    const newText = ['a', 'x', 'c', 'd', 'e'].join('\n');

    const lines = diffLines(oldText, newText);
    expect(lines).toEqual([
      { type: 'equal', text: 'a', oldLine: 1, newLine: 1 },
      { type: 'remove', text: 'b', oldLine: 2, newLine: null },
      { type: 'add', text: 'x', oldLine: null, newLine: 2 },
      { type: 'equal', text: 'c', oldLine: 3, newLine: 3 },
      { type: 'equal', text: 'd', oldLine: 4, newLine: 4 },
      { type: 'add', text: 'e', oldLine: null, newLine: 5 },
    ]);

    const result = computeTextDiff(oldText, newText);
    expect(result.stats).toEqual({
      added: 2,
      removed: 1,
      unchanged: 3,
      oldLines: 4,
      newLines: 5,
    });
    expect(result.sideBySide.map((r) => r.type)).toEqual([
      'equal',
      'modify',
      'equal',
      'equal',
      'add',
    ]);
  });

  it('字符级 Diff 精确拆分中英文修改片段', () => {
    const inline = diffInlineChars('tools_count = 53', 'tools_count = 59');
    expect(inline.leftSegments).toEqual([
      { type: 'equal', text: 'tools_count = 5' },
      { type: 'remove', text: '3' },
    ]);
    expect(inline.rightSegments).toEqual([
      { type: 'equal', text: 'tools_count = 5' },
      { type: 'add', text: '9' },
    ]);

    const zh = diffInlineChars('小枫工具箱旧版', '小枫工具箱新版');
    expect(zh.leftSegments).toEqual([
      { type: 'equal', text: '小枫工具箱' },
      { type: 'remove', text: '旧' },
      { type: 'equal', text: '版' },
    ]);
    expect(zh.rightSegments).toEqual([
      { type: 'equal', text: '小枫工具箱' },
      { type: 'add', text: '新' },
      { type: 'equal', text: '版' },
    ]);
  });

  it('忽略空白与忽略大小写选项生效', () => {
    expect(normalizeForCompare('  Hello   World\t', { ignoreWhitespace: true, ignoreCase: true })).toBe(
      'hello world',
    );

    const oldText = '  Hello   World\nSecond Line';
    const newText = 'hello world\nsecond line';

    expect(computeTextDiff(oldText, newText).hasChanges).toBe(true);
    expect(computeTextDiff(oldText, newText, { ignoreWhitespace: true }).hasChanges).toBe(true);
    expect(
      computeTextDiff(oldText, newText, { ignoreWhitespace: true, ignoreCase: true }).hasChanges,
    ).toBe(false);
  });

  it('生成标准 GNU Unified Patch 含正确头、单/多 hunk 坐标与 +/- 标记', () => {
    const oldText = 'line1\nline2\nline3\nline4\nline5\nline6';
    const newText = 'line1\nline2-edited\nline3\nline4\nline5\nline6\nline7';

    const patch = generateUnifiedPatch(oldText, newText, {
      oldLabel: 'a/demo.txt',
      newLabel: 'b/demo.txt',
      contextLines: 1,
    });

    expect(patch).toContain('--- a/demo.txt\n+++ b/demo.txt\n');
    expect(patch).toContain('@@ -1,3 +1,3 @@\n');
    expect(patch).toContain('\n-line2\n+line2-edited\n');
    expect(patch).toContain('@@ -6 +6,2 @@\n');
    expect(patch).toContain('\n+line7\n');

    // 相邻变更块上下文重叠时自动合并为单个 hunk
    const merged = generateUnifiedPatch('a\nb\nc\nd', 'a\nb2\nc\nd\ne', { contextLines: 1 });
    expect(merged).toContain('@@ -1,4 +1,5 @@\n');
  });
});
