export interface TextStats {
  chineseChars: number;
  englishWords: number;
  charsWithSpaces: number;
  charsWithoutSpaces: number;
  lines: number;
  paragraphs: number;
  readingMinutes: number;
}

const CHINESE_CHAR = /[\u3400-\u9FFF]/g;
const ENGLISH_WORD = /\b[A-Za-z]+(?:['’-][A-Za-z]+)*\b/g;
const LINE_BREAK = /\r\n|\r|\n/;

function isContentLine(line: string): boolean {
  return line.trim().length > 0;
}

function splitLines(text: string): string[] {
  return text === '' ? [] : text.split(LINE_BREAK);
}

/** 实时统计中文/英文、字符、行数、段落数与预估阅读时间。 */
export function analyzeText(text: string): TextStats {
  const chineseChars = Array.from(text.match(CHINESE_CHAR) ?? []).length;
  const englishWords = Array.from(text.match(ENGLISH_WORD) ?? []).length;
  const charsWithSpaces = text.length;
  const charsWithoutSpaces = text.replace(/\s/g, '').length;
  const lines = splitLines(text).length;

  let paragraphs = 0;
  let inParagraph = false;
  for (const line of splitLines(text)) {
    if (isContentLine(line)) {
      if (!inParagraph) {
        paragraphs += 1;
        inParagraph = true;
      }
    } else {
      inParagraph = false;
    }
  }

  const readingMinutes =
    text.length === 0 ? 0 : Math.max(1, Math.ceil(chineseChars / 300 + englishWords / 200));

  return {
    chineseChars,
    englishWords,
    charsWithSpaces,
    charsWithoutSpaces,
    lines,
    paragraphs,
    readingMinutes,
  };
}

/** 按行去重：仅保留非空行的首次出现，连续空行折叠为一个，首尾空行剔除。 */
export function dedupeLines(text: string): string {
  const lines = splitLines(text);
  if (lines.length === 0) return '';

  const seen = new Set<string>();
  const result: string[] = [];
  for (const line of lines) {
    if (!isContentLine(line)) {
      if (result.length > 0 && isContentLine(result[result.length - 1]!)) {
        result.push('');
      }
      continue;
    }
    if (seen.has(line)) continue;
    seen.add(line);
    result.push(line);
  }
  while (result.length > 0 && !isContentLine(result[result.length - 1]!)) {
    result.pop();
  }
  return result.join('\n');
}

/** 按中文拼音顺序排序非空行，空行统一移至末尾，输出统一使用 \n。 */
export function sortLines(text: string, order: 'asc' | 'desc'): string {
  const lines = splitLines(text);
  if (lines.length === 0) return '';

  const content = lines.filter(isContentLine);
  const blanks = lines.filter((line) => !isContentLine(line));
  content.sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
  if (order === 'desc') content.reverse();
  return [...content, ...blanks].join('\n');
}

/** 移除所有空行与仅含空白的行，保留剩余行顺序。 */
export function removeEmptyLines(text: string): string {
  return splitLines(text).filter(isContentLine).join('\n');
}

/** 使用原生 String.replace 支持 $1 等捕获引用，并返回实际替换次数。 */
export function regexReplace(
  text: string,
  pattern: string,
  replacement: string,
  flags: string,
): { ok: true; value: string; count: number } | { ok: false; error: string } {
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, flags);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : '正则表达式无效',
    };
  }

  // 原生 replace 的回调形式会自动推进全局匹配的 lastIndex，零宽匹配也不会死循环。
  let count = 0;
  if (regex.global) {
    text.replace(regex, () => {
      count += 1;
      return '';
    });
  } else if (new RegExp(pattern, flags).test(text)) {
    count = 1;
  }

  const value = text.replace(regex, replacement);
  return { ok: true, value, count };
}
