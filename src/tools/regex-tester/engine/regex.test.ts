import { describe, expect, it } from 'vitest';
import { REGEX_PRESETS, testRegex } from './regex';

describe('regex-tester 核心匹配', () => {
  it('全局与忽略大小写匹配', () => {
    const result = testRegex('hello', 'gi', 'Hello, hello, HELLO!');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.matches).toHaveLength(3);
      expect(result.matches.map((m) => [m.index, m.text])).toEqual([
        [0, 'Hello'],
        [7, 'hello'],
        [14, 'HELLO'],
      ]);
      expect(result.truncated).toBe(false);
    }
  });

  it('无 g 标志时仅返回首个匹配，未知标志被忽略', () => {
    const result = testRegex('cat', 'xyz', 'cat cat cat');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.matches).toHaveLength(1);
      expect(result.matches[0]).toEqual({
        index: 0,
        text: 'cat',
        groups: [{ index: 0, value: 'cat' }],
      });
    }
  });

  it('支持位置捕获组与命名捕获组', () => {
    const result = testRegex(String.raw`(?<year>\d{4})-(\d{2})-(\d{2})`, 'g', '2026-01-05 和 2025-12-31');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.matches).toHaveLength(2);
      expect(result.matches[0]).toEqual({
        index: 0,
        text: '2026-01-05',
        groups: [
          { index: 0, value: '2026-01-05' },
          { index: 1, name: 'year', value: '2026' },
          { index: 2, value: '01' },
          { index: 3, value: '05' },
        ],
      });
      expect(result.matches[1]!.groups[1]).toEqual({ index: 1, name: 'year', value: '2025' });
    }
  });

  it('非法正则返回语法错误信息', () => {
    const result = testRegex('[unclosed', 'g', 'abc');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toBeTruthy();
  });

  it('零宽匹配 (?=a) 安全终止并在超限时标记 truncated', () => {
    const result = testRegex('(?=a)', 'g', 'a'.repeat(2500));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.matches).toHaveLength(1000);
      expect(result.matches.every((m) => m.text === '')).toBe(true);
      expect(result.truncated).toBe(true);
    }
  });

  it('零宽匹配 a* 在无非匹配字符时安全终止', () => {
    const result = testRegex('a*', 'g', 'bbb');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.matches.length).toBeLessThanOrEqual(1000);
      expect(result.matches.length).toBeGreaterThan(0);
    }
  });

  it('零宽匹配按 Unicode 码点前进，不拆断代理对', () => {
    const result = testRegex('(?=😀)', 'gu', '😀😀');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.matches.map((m) => m.index)).toEqual([0, 2]);
    }
  });

  it('超长输入被截断并标记 truncated', () => {
    const result = testRegex('a', 'g', 'a'.repeat(200001));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.matches).toHaveLength(1000);
      expect(result.truncated).toBe(true);
    }
  });
});

describe('REGEX_PRESETS 预设', () => {
  it('每个预设均能在其示例文本中匹配到结果', () => {
    for (const preset of REGEX_PRESETS) {
      const result = testRegex(preset.pattern, preset.flags, preset.sample);
      expect(result.ok, `${preset.label} 正则应合法`).toBe(true);
      if (result.ok) {
        expect(result.matches.length, `${preset.label} 应在示例中命中`).toBeGreaterThan(0);
      }
    }
  });

  it('包含规格要求的全部预设', () => {
    const labels = REGEX_PRESETS.map((preset) => preset.label);
    expect(labels).toEqual(
      expect.arrayContaining([
        '手机号(中国大陆)',
        '邮箱',
        '身份证(18位)',
        'URL',
        'IPv4',
        '日期(YYYY-MM-DD)',
        '中文字符',
        '邮政编码',
      ]),
    );
  });
});
