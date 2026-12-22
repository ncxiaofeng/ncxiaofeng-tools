export interface CaptureGroup {
  index: number;
  name?: string;
  value: string;
}

export interface RegexMatch {
  index: number;
  text: string;
  groups: CaptureGroup[];
}

export type RegexResult =
  | { ok: true; matches: RegexMatch[]; truncated: boolean }
  | { ok: false; error: string };

export interface RegexPreset {
  label: string;
  pattern: string;
  flags: string;
  sample: string;
}

const ALLOWED_FLAGS = new Set(['g', 'i', 'm', 's', 'u']);
const MAX_MATCHES = 1000;
const MAX_INPUT = 200000;

/** 扫描源码中的捕获组，按序号返回命名组的名称（序号 0 对应第 1 个捕获组）。 */
function extractGroupNames(pattern: string): (string | undefined)[] {
  const names: (string | undefined)[] = [];
  let inClass = false;
  let escaped = false;

  for (let i = 0; i < pattern.length; i += 1) {
    const ch = pattern[i]!;
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '[') {
      inClass = true;
      continue;
    }
    if (ch === ']') {
      inClass = false;
      continue;
    }
    if (inClass || ch !== '(') continue;

    if (pattern[i + 1] === '?') {
      const third = pattern[i + 2];
      const fourth = pattern[i + 3];
      if (third === '<' && fourth !== '=' && fourth !== '!') {
        const end = pattern.indexOf('>', i + 3);
        if (end !== -1) {
          names.push(pattern.slice(i + 3, end));
          i = end;
        } else {
          names.push(undefined);
        }
      }
      continue;
    }
    names.push(undefined);
  }
  return names;
}

/** 安全执行正则测试，支持 g/i/m/s/u、命名捕获组，并对零宽匹配与超长输入设防。 */
export function testRegex(pattern: string, flags: string, input: string): RegexResult {
  const safeFlags = Array.from(new Set(Array.from(flags)))
    .filter((flag) => ALLOWED_FLAGS.has(flag))
    .join('');

  let regex: RegExp;
  try {
    regex = new RegExp(pattern, safeFlags);
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : '正则表达式无效',
    };
  }

  const inputCapped = input.length > MAX_INPUT;
  const source = inputCapped ? input.slice(0, MAX_INPUT) : input;
  const groupNames = extractGroupNames(pattern);
  const matches: RegexMatch[] = [];
  let truncated = inputCapped;
  let reachedCap = false;

  while (matches.length < MAX_MATCHES) {
    const match = regex.exec(source);
    if (!match) break;

    const groups: CaptureGroup[] = [{ index: 0, value: match[0] }];
    for (let i = 1; i < match.length; i += 1) {
      const name = groupNames[i - 1];
      groups.push(
        name
          ? { index: i, name, value: match[i] ?? '' }
          : { index: i, value: match[i] ?? '' },
      );
    }
    matches.push({ index: match.index, text: match[0], groups });

    if (!regex.global) break;

    // 零宽匹配时 native exec 不会推进 lastIndex，需按 Unicode 码点手动前进。
    if (match[0].length === 0) {
      const codePoint = source.codePointAt(regex.lastIndex);
      regex.lastIndex += codePoint !== undefined && codePoint > 0xffff ? 2 : 1;
      if (regex.lastIndex > source.length) break;
    }
    if (matches.length === MAX_MATCHES) {
      reachedCap = true;
      break;
    }
  }

  if (reachedCap && regex.global) {
    // 再探一次，确认是否确实还有更多匹配需要提示截断。
    if (regex.exec(source) !== null) truncated = true;
  }

  return { ok: true, matches, truncated };
}

export const REGEX_PRESETS: readonly RegexPreset[] = [
  {
    label: '手机号(中国大陆)',
    pattern: String.raw`1[3-9]\d{9}`,
    flags: 'g',
    sample: '客服热线：13800138000，备用号码 19912345678；无效号码 12345678901',
  },
  {
    label: '邮箱',
    pattern: String.raw`[\w.+-]+@[\w-]+\.[\w.-]+`,
    flags: 'gi',
    sample: '联系邮箱：alice@example.com 或 bob.smith+dev@sub-domain.co.cn；错误地址 user@localhost',
  },
  {
    label: '身份证(18位)',
    pattern: String.raw`[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx]`,
    flags: 'g',
    sample: '身份证号：11010519900307123X；另一个：310101200112314521',
  },
  {
    label: 'URL',
    pattern: String.raw`https?:\/\/[^\s<>"'）)]+`,
    flags: 'gi',
    sample: '官网 https://example.com/docs?lang=zh#intro 与 http://localhost:5173/tool/regex-tester',
  },
  {
    label: 'IPv4',
    pattern: String.raw`\b(?:(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d{2}|[1-9]?\d)\b`,
    flags: 'g',
    sample: '网关 192.168.1.1，DNS 8.8.8.8，广播地址 255.255.255.255；非法 999.1.1.1',
  },
  {
    label: '日期(YYYY-MM-DD)',
    pattern: String.raw`\b(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b`,
    flags: 'g',
    sample: '开始日期 2026-01-05，截止 2026-12-31；旧格式 2026/01/05',
  },
  {
    label: '中文字符',
    pattern: String.raw`[\u3400-\u9FFF]+`,
    flags: 'g',
    sample: '小枫工具箱，全程本地离线运行。Hello 世界！',
  },
  {
    label: '邮政编码',
    pattern: String.raw`\b[1-9]\d{5}\b`,
    flags: 'g',
    sample: '邮编：100000，上海市 200031；无效 012345',
  },
];
