import { describe, expect, it } from 'vitest';
import {
  analyzeText,
  dedupeLines,
  regexReplace,
  removeEmptyLines,
  sortLines,
} from './stats';

describe('text-stats 文本统计', () => {
  it('空文本所有指标为 0', () => {
    expect(analyzeText('')).toEqual({
      chineseChars: 0,
      englishWords: 0,
      charsWithSpaces: 0,
      charsWithoutSpaces: 0,
      lines: 0,
      paragraphs: 0,
      readingMinutes: 0,
    });
  });

  it('中英混合正确统计中文字符、英文词与含/不含空格字符数', () => {
    const text = '你好世界 Hello world! It\'s fine — 小枫工具箱';
    const stats = analyzeText(text);
    expect(stats.chineseChars).toBe(9);
    expect(stats.englishWords).toBe(4);
    expect(stats.charsWithSpaces).toBe(text.length);
    expect(stats.charsWithoutSpaces).toBe(text.replace(/\s/g, '').length);
    expect(stats.charsWithoutSpaces).toBeLessThan(stats.charsWithSpaces);
  });

  it('英文缩写与连字符词组按一个词计数', () => {
    const stats = analyzeText("don't state-of-the-art Co-op AI");
    expect(stats.englishWords).toBe(4);
  });

  it('行数兼容 \r\n、\r、\n 且段落数按连续非空行块计算', () => {
    const text = '第一段一行\n第一段二行\r\n\r\n第二段\r第三段\r\n\r\n   \n\n第四段';
    const stats = analyzeText(text);
    expect(stats.lines).toBe(9);
    expect(stats.paragraphs).toBe(3);
  });

  it('阅读时间向上取整且非空文本至少 1 分钟', () => {
    expect(analyzeText('   ').readingMinutes).toBe(1);
    expect(analyzeText('中'.repeat(300)).readingMinutes).toBe(1);
    expect(analyzeText('中'.repeat(301)).readingMinutes).toBe(2);
    expect(analyzeText('word '.repeat(200)).readingMinutes).toBe(1);
    expect(analyzeText('word '.repeat(201)).readingMinutes).toBe(2);
    expect(analyzeText('中'.repeat(300) + 'word '.repeat(200)).readingMinutes).toBe(2);
  });

  it('字符长度按 UTF-16 长度统计，中文正则仅覆盖 CJK 扩展 A 与基本区', () => {
    const stats = analyzeText('😀');
    expect(stats.charsWithSpaces).toBe(2);
    expect(stats.charsWithoutSpaces).toBe(2);
    expect(stats.chineseChars).toBe(0);
  });
});

describe('text-stats 行整理', () => {
  it('dedupeLines 保留首次出现顺序并去重非空行', () => {
    expect(dedupeLines('苹果\n香蕉\n苹果\n橙子\n香蕉')).toBe('苹果\n香蕉\n橙子');
    expect(dedupeLines('  \nA\n\nA\n   \nB\n\n')).toBe('A\n\nB');
    expect(dedupeLines('')).toBe('');
    expect(dedupeLines('\n\n  \n')).toBe('');
  });

  it('sortLines 按 zh-Hans-CN 升序与降序排列并将空行移至末尾', () => {
    const input = '香蕉\r\n\r\n苹果\n橙子\n  \n葡萄';
    const expected = ['香蕉', '苹果', '橙子', '葡萄'].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
    expect(sortLines(input, 'asc')).toBe([...expected, '', '  '].join('\n'));
    expect(sortLines(input, 'desc')).toBe([...expected].reverse().concat('', '  ').join('\n'));
    expect(sortLines('', 'asc')).toBe('');
  });

  it('removeEmptyLines 删除空行与纯空白行', () => {
    expect(removeEmptyLines('a\n\n  \nb\r\nc\n')).toBe('a\nb\nc');
    expect(removeEmptyLines('\n \n')).toBe('');
  });
});

describe('text-stats 正则批量替换', () => {
  it('支持 $1 捕获引用与全局替换并返回替换次数', () => {
    expect(regexReplace('张三 13800138000，李四 13900139000', '(\\d{11})', '[$1]', 'g')).toEqual({
      ok: true,
      value: '张三 [13800138000]，李四 [13900139000]',
      count: 2,
    });
  });

  it('无 g 标志时仅替换第一处', () => {
    expect(regexReplace('foo foo foo', 'foo', 'bar', '')).toEqual({
      ok: true,
      value: 'bar foo foo',
      count: 1,
    });
  });

  it('零宽全局替换不会死循环', () => {
    const result = regexReplace('abab', '(?=a)', '-', 'g');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toBe('-ab-ab');
      expect(result.count).toBe(2);
    }
  });

  it('非法正则返回错误信息', () => {
    const result = regexReplace('abc', '[unclosed', 'x', 'g');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBeTruthy();
  });
});
