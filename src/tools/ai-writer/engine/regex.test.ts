import { describe, expect, it } from 'vitest';
import { extractRegexLiteral, testRegexLiteral } from './regex';

describe('AI 正则生成结果解析', () => {
  it('从首行提取 /pattern/flags，并支持代码块包裹', () => {
    const first = extractRegexLiteral(String.raw`/^\d{11}$/g
说明：11 位数字。`);
    expect(first).toEqual({ pattern: String.raw`^\d{11}$`, flags: 'g', literal: String.raw`/^\d{11}$/g` });

    const fenced = extractRegexLiteral(`\`\`\`regex
/[A-Z]+/gi
\`\`\`
说明：匹配大写字母。`);
    expect(fenced?.literal).toBe('/[A-Z]+/gi');

    expect(extractRegexLiteral('这是一段没有正则的说明文字。')).toBeNull();
    expect(extractRegexLiteral('')).toBeNull();
  });

  it('示例文本试匹配：返回全部命中位置，无效正则返回错误', () => {
    const literal = extractRegexLiteral('/\\d+/g')!;
    const result = testRegexLiteral(literal, 'a1 b22 c333');
    expect(result.valid).toBe(true);
    expect(result.matches.map((match) => match.value)).toEqual(['1', '22', '333']);
    expect(result.matches[0]!.index).toBe(1);
    expect(result.truncated).toBe(false);

    const invalid = extractRegexLiteral('/[/g')!;
    const invalidResult = testRegexLiteral(invalid, 'abc');
    expect(invalidResult.valid).toBe(false);
    expect(invalidResult.error.length).toBeGreaterThan(0);
    expect(invalidResult.matches).toEqual([]);
  });

  it('空匹配不会死循环，并限制最多 50 条', () => {
    const literal = extractRegexLiteral('/a*/g')!;
    const result = testRegexLiteral(literal, 'baaaac');
    expect(result.valid).toBe(true);
    expect(result.matches.length).toBeLessThanOrEqual(51);
    expect(result.matches.length).toBeGreaterThan(0);
  });
});
