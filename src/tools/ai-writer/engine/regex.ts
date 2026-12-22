/**
 * 从 AI 输出里提取 JavaScript 正则字面量，并用用户提供的示例文本做安全试匹配。
 * 全部为纯函数，不执行任何 eval / new Function，只使用 new RegExp。
 */

export interface RegexLiteral {
  /** new RegExp 使用的模式字符串（不含两侧斜杠） */
  pattern: string;
  flags: string;
  /** 原始字面量，如 /^\d+$/g */
  literal: string;
}

export interface RegexMatchSample {
  value: string;
  index: number;
}

export interface RegexTestResult {
  valid: boolean;
  error: string;
  matches: RegexMatchSample[];
  /** 达到安全上限时截断（避免空匹配无限循环或结果爆炸） */
  truncated: boolean;
}

const REGEX_LITERAL_SOURCE = '\\/((?:\\\\.|[^/\\n\\\\])+)\\/([dgimsuvy]*)';
const REGEX_LINE = new RegExp(`^\\s*${REGEX_LITERAL_SOURCE}\\s*$`);
const REGEX_ANYWHERE = new RegExp(REGEX_LITERAL_SOURCE);

function parseLiteralAt(text: string, matcher: RegExp): RegexLiteral | null {
  const match = matcher.exec(text);
  if (!match) return null;
  const pattern = match[1] ?? '';
  const flags = match[2] ?? '';
  if (!pattern) return null;
  return { pattern, flags, literal: `/${pattern}/${flags}` };
}

function stripCodeFences(text: string): string {
  return text.replace(/```[a-zA-Z]*\s*\n?/g, '').replace(/```/g, '');
}

/** 优先在首行 / 代码块内查找「整行就是一个正则字面量」；找不到再退化为全文首次出现。 */
export function extractRegexLiteral(output: string): RegexLiteral | null {
  if (!output.trim()) return null;
  const cleaned = stripCodeFences(output);
  const lines = cleaned.split(/\r?\n/);
  for (const line of lines) {
    const literal = parseLiteralAt(line, REGEX_LINE);
    if (literal) return literal;
  }
  return parseLiteralAt(cleaned, REGEX_ANYWHERE);
}

/** 用 new RegExp 安全试匹配示例文本（最多 50 条，空匹配自动步进避免死循环）。 */
export function testRegexLiteral(literal: RegexLiteral, sample: string): RegexTestResult {
  if (!sample) {
    return { valid: true, error: '', matches: [], truncated: false };
  }
  const flags = literal.flags.includes('g') ? literal.flags : `${literal.flags}g`;
  let regexp: RegExp;
  try {
    regexp = new RegExp(literal.pattern, flags);
  } catch (error) {
    return {
      valid: false,
      error: error instanceof Error ? error.message : '正则表达式语法无效',
      matches: [],
      truncated: false,
    };
  }

  const matches: RegexMatchSample[] = [];
  let truncated = false;
  while (matches.length < 50) {
    const match = regexp.exec(sample);
    if (!match) break;
    matches.push({ value: match[0], index: match.index });
    if (match[0].length === 0) regexp.lastIndex += 1;
    if (regexp.lastIndex > sample.length) break;
  }
  if (matches.length >= 50) truncated = true;
  return { valid: true, error: '', matches, truncated };
}
