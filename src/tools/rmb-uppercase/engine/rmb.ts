const DIGITS = ['零', '壹', '贰', '叁', '肆', '伍', '陆', '柒', '捌', '玖'] as const;
const SMALL_UNITS = ['', '拾', '佰', '仟'] as const;
// 金融大写习惯用「万亿」表示 10^12，而非「兆」。
const GROUP_UNITS = ['', '万', '亿', '万亿', '京'] as const;

interface ParsedAmount {
  integer: string;
  jiao: number;
  fen: number;
  negative: boolean;
}

/** 科学计数法展开为普通十进制字符串，避免 String(1e21) 这类文本进入解析器。 */
function numberToPlain(value: number): string {
  const text = String(value);
  const eIndex = text.indexOf('e');
  if (eIndex === -1) return text;

  const mantissa = text.slice(0, eIndex);
  const exponent = Number(text.slice(eIndex + 1));
  if (!Number.isInteger(exponent)) return text;

  const negative = mantissa.startsWith('-');
  const unsigned = negative ? mantissa.slice(1) : mantissa;
  const dotIndex = unsigned.indexOf('.');
  const intDigits = dotIndex === -1 ? unsigned : unsigned.slice(0, dotIndex);
  const fracDigits = dotIndex === -1 ? '' : unsigned.slice(dotIndex + 1);
  const digits = `${intDigits}${fracDigits}`;
  const point = intDigits.length + exponent;

  let plain: string;
  if (point <= 0) {
    plain = `0.${'0'.repeat(-point)}${digits}`;
  } else if (point >= digits.length) {
    plain = `${digits}${'0'.repeat(point - digits.length)}`;
  } else {
    plain = `${digits.slice(0, point)}.${digits.slice(point)}`;
  }
  return negative ? `-${plain}` : plain;
}

/** 解析金额；字符串输入走纯字符串运算，不经过浮点转换。 */
function parseAmount(amount: number | string): ParsedAmount {
  let text: string;
  if (typeof amount === 'number') {
    if (!Number.isFinite(amount)) throw new Error('金额无效');
    text = numberToPlain(amount);
  } else {
    text = amount.trim();
  }

  const match = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(text);
  if (!match || (!match[2] && !match[3])) throw new Error('金额无效');

  const sign = match[1] ?? '';
  const intRaw = match[2] || '0';
  const fracRaw = match[3] ?? '';
  const negative = sign === '-' && /[1-9]/.test(`${intRaw}${fracRaw}`);
  const integer = intRaw.replace(/^0+(?=\d)/, '') || '0';
  const padded = `${fracRaw}00`;

  return {
    integer,
    jiao: Number(padded[0]),
    fen: Number(padded[1]),
    negative,
  };
}

/** 四位一组内部转换，例如 0050 → 伍拾、1001 → 壹仟零壹。 */
function groupToChinese(group: string): string {
  let text = '';
  let zeroPending = false;

  for (let i = 0; i < group.length; i += 1) {
    const digit = Number(group[i]);
    const unit = SMALL_UNITS[group.length - 1 - i] ?? '';
    if (digit === 0) {
      if (text !== '') zeroPending = true;
    } else {
      if (zeroPending) {
        text += DIGITS[0];
        zeroPending = false;
      }
      text += DIGITS[digit] + unit;
    }
  }

  return text;
}

/** 整数部分转换：万 / 亿 / 兆 / 京 分组，连续零合并为一个「零」。 */
function integerToChinese(integer: string): string {
  if (integer === '0') return DIGITS[0];

  const groups: string[] = [];
  let rest = integer;
  while (rest.length > 0) {
    groups.unshift(rest.slice(-4));
    rest = rest.slice(0, -4);
  }

  let text = '';
  let zeroPending = false;

  groups.forEach((group, index) => {
    const groupText = groupToChinese(group);
    if (groupText === '') {
      if (text !== '') zeroPending = true;
      return;
    }

    const position = groups.length - 1 - index;
    const unit = GROUP_UNITS[position] ?? GROUP_UNITS[GROUP_UNITS.length - 1];
    if (text !== '' && (zeroPending || group.startsWith('0'))) {
      text += DIGITS[0];
    }
    text += groupText + unit;
    zeroPending = false;
  });

  return text;
}

/** 数字或金额字符串转人民币中文大写。 */
export function toRmbUppercase(amount: number | string): string {
  const { integer, jiao, fen, negative } = parseAmount(amount);
  const integerText = integerToChinese(integer);

  let result: string;
  if (jiao === 0 && fen === 0) {
    result = `${integerText}元整`;
  } else if (jiao === 0) {
    result = `${integerText}元零${DIGITS[fen]}分`;
  } else if (fen === 0) {
    result = `${integerText}元${DIGITS[jiao]}角整`;
  } else {
    result = `${integerText}元${DIGITS[jiao]}角${DIGITS[fen]}分`;
  }

  return negative ? `负${result}` : result;
}
