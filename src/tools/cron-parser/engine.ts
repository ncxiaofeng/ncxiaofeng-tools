/**
 * Cron 表达式纯解析与推演引擎：
 * - 支持标准 5 位（分 时 日 月 周）与带秒 6 位（秒 分 时 日 月 周）
 * - 支持通配 *、区间 A-B、步长 *\/S / A/S / A-B/S、列表 a,b,c 及月/周英文缩写
 * - 中文自然语言解读与逐字段语义拆解
 * - 毫秒级跨月/跨年/闰年 2 月 29 日未来 N 次触发推演与距今倒计时
 */

export type CronFieldKey = 'second' | 'minute' | 'hour' | 'dayOfMonth' | 'month' | 'dayOfWeek';

export interface CronFieldSpec {
  key: CronFieldKey;
  label: string;
  min: number;
  max: number;
  raw: string;
  wildcard: boolean;
  values: number[];
  description: string;
}

export interface ParsedCron {
  expression: string;
  hasSeconds: boolean;
  fields: Record<CronFieldKey, CronFieldSpec>;
  summary: string;
}

export type ParseCronResult =
  | { ok: true; cron: ParsedCron }
  | { ok: false; error: string };

export interface CronPreset {
  id: string;
  label: string;
  expression: string;
  note: string;
}

export const CRON_PRESETS: readonly CronPreset[] = [
  { id: 'every-min', label: '每分钟', expression: '* * * * *', note: '每分钟整点触发' },
  { id: 'every-5min', label: '每 5 分钟', expression: '*/5 * * * *', note: '健康检查 / 轮询' },
  { id: 'hourly', label: '每小时整点', expression: '0 * * * *', note: '每小时第 0 分' },
  { id: 'daily-midnight', label: '每天凌晨 0 点', expression: '0 0 * * *', note: '日志切分 / 日终汇总' },
  { id: 'weekday-9am', label: '工作日 09:00', expression: '0 9 * * 1-5', note: '周一至周五早间提醒' },
  { id: 'weekly-mon', label: '每周一 08:30', expression: '30 8 * * MON', note: '周报汇总调度' },
  { id: 'monthly-first', label: '每月 1 日 02:00', expression: '0 2 1 * *', note: '月度账单 / 备份' },
  { id: 'every-10s', label: '每 10 秒（6 位）', expression: '*/10 * * * * *', note: '带秒高频调度' },
  { id: 'leap-day', label: '闰年 2 月 29 日', expression: '0 0 29 2 *', note: '四年一遇零点' },
] as const;

const MONTH_ALIASES: Readonly<Record<string, number>> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

const DOW_ALIASES: Readonly<Record<string, number>> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

const DOW_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

const MACRO_EXPRESSIONS: Readonly<Record<string, string>> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

const pad2 = (n: number): string => String(n).padStart(2, '0');

function parseAtom(
  token: string,
  min: number,
  max: number,
  aliases?: Readonly<Record<string, number>>,
  allowSevenAsZero = false,
): number {
  const upper = token.toUpperCase();
  if (aliases && upper in aliases) {
    return aliases[upper]!;
  }
  if (!/^\d+$/.test(token)) {
    throw new Error(`包含无法识别的值 "${token}"`);
  }
  const num = Number(token);
  if (allowSevenAsZero && num === 7) return 7;
  if (!Number.isInteger(num) || num < min || num > max) {
    throw new Error(`数值 ${num} 超出允许范围 [${min}, ${allowSevenAsZero ? 7 : max}]`);
  }
  return num;
}

function parseField(
  raw: string,
  key: CronFieldKey,
  label: string,
  min: number,
  max: number,
  aliases?: Readonly<Record<string, number>>,
  isDayOfWeek = false,
): CronFieldSpec {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(`${label}字段不能为空`);
  }

  // 允许的通配标记：标准 * 或 Quartz 兼容的 ?（仅日/周字段允许 ?）
  const normalizedWildcard =
    trimmed === '*' || (trimmed === '?' && (key === 'dayOfMonth' || key === 'dayOfWeek'));
  if (trimmed === '?' && key !== 'dayOfMonth' && key !== 'dayOfWeek') {
    throw new Error(`${label}字段不支持 "?" 通配符`);
  }

  const values = new Set<number>();
  const segments = normalizedWildcard ? ['*'] : trimmed.split(',');

  for (const segment of segments) {
    if (!segment) {
      throw new Error(`${label}字段存在空列表项（请检查多余逗号）`);
    }
    const slashParts = segment.split('/');
    if (slashParts.length > 2) {
      throw new Error(`${label}字段步长语法无效："${segment}"`);
    }
    const [basePart, stepPart] = slashParts as [string, string | undefined];
    let step = 1;
    if (stepPart !== undefined) {
      if (!/^\d+$/.test(stepPart)) {
        throw new Error(`${label}字段步长必须是正整数："${segment}"`);
      }
      step = Number(stepPart);
      if (step <= 0) {
        throw new Error(`${label}字段步长必须大于 0："${segment}"`);
      }
      if (step > max - min + 1 && !isDayOfWeek) {
        throw new Error(`${label}字段步长 ${step} 超出合理范围`);
      }
    }

    if (basePart === '*' || (basePart === '?' && (key === 'dayOfMonth' || key === 'dayOfWeek'))) {
      for (let v = min; v <= max; v += step) {
        values.add(v);
      }
      continue;
    }

    const rangeParts = basePart.split('-');
    if (rangeParts.length > 2) {
      throw new Error(`${label}字段区间语法无效："${segment}"`);
    }

    if (rangeParts.length === 1) {
      const start = parseAtom(rangeParts[0]!, min, max, aliases, isDayOfWeek);
      if (stepPart !== undefined) {
        const end = isDayOfWeek && start === 7 ? 7 : max;
        const startNorm = start === 7 ? 0 : start;
        for (let v = startNorm; v <= Math.min(end, max); v += step) {
          values.add(v);
        }
      } else {
        values.add(isDayOfWeek && start === 7 ? 0 : start);
      }
      continue;
    }

    const [startRaw, endRaw] = rangeParts as [string, string];
    if (!startRaw || !endRaw) {
      throw new Error(`${label}字段区间不完整："${segment}"`);
    }
    const startVal = parseAtom(startRaw, min, max, aliases, isDayOfWeek);
    const endVal = parseAtom(endRaw, min, max, aliases, isDayOfWeek);
    // 星期允许 5-7（周五到周日）
    if (startVal > endVal) {
      throw new Error(`${label}字段区间起始值大于结束值："${segment}"`);
    }
    for (let v = startVal; v <= endVal; v += step) {
      values.add(isDayOfWeek && v === 7 ? 0 : v);
    }
  }

  const sorted = Array.from(values).sort((a, b) => a - b);
  if (sorted.length === 0) {
    throw new Error(`${label}字段没有匹配到任何合法值`);
  }

  const spec: CronFieldSpec = {
    key,
    label,
    min,
    max,
    raw: trimmed,
    wildcard: normalizedWildcard,
    values: sorted,
    description: '',
  };
  spec.description = describeField(spec);
  return spec;
}

function formatValue(key: CronFieldKey, value: number): string {
  switch (key) {
    case 'second':
      return `${value} 秒`;
    case 'minute':
      return `${value} 分`;
    case 'hour':
      return `${pad2(value)} 时`;
    case 'dayOfMonth':
      return `${value} 日`;
    case 'month':
      return `${value} 月`;
    case 'dayOfWeek':
      return DOW_NAMES[value] ?? `周${value}`;
  }
}

function unitName(key: CronFieldKey): string {
  switch (key) {
    case 'second':
      return '秒';
    case 'minute':
      return '分钟';
    case 'hour':
      return '小时';
    case 'dayOfMonth':
      return '天';
    case 'month':
      return '个月';
    case 'dayOfWeek':
      return '天（按周）';
  }
}

function describeField(spec: CronFieldSpec): string {
  if (spec.wildcard) {
    switch (spec.key) {
      case 'second':
        return '每秒';
      case 'minute':
        return '每分钟';
      case 'hour':
        return '每小时';
      case 'dayOfMonth':
        return '每天';
      case 'month':
        return '每月';
      case 'dayOfWeek':
        return '每周任意一天';
    }
  }

  const stepMatch = /^\*\/(\d+)$/.exec(spec.raw);
  if (stepMatch) {
    return `每隔 ${Number(stepMatch[1])} ${unitName(spec.key)}`;
  }

  if (spec.values.length === 1) {
    return `第 ${formatValue(spec.key, spec.values[0]!)}`;
  }

  // 检测连续区间（如 1-5）
  const isContiguous = spec.values.every(
    (v, idx) => idx === 0 || v === spec.values[idx - 1]! + 1,
  );
  if (isContiguous && spec.values.length >= 3) {
    const first = formatValue(spec.key, spec.values[0]!);
    const last = formatValue(spec.key, spec.values[spec.values.length - 1]!);
    return `${first}至${last}`;
  }

  const listed = spec.values.map((v) => formatValue(spec.key, v));
  if (listed.length <= 6) {
    return listed.join('、');
  }
  return `${listed.slice(0, 5).join('、')} 等共 ${listed.length} 项`;
}

/** 生成清晰自然的中文摘要。 */
export function describeCron(parsed: Omit<ParsedCron, 'summary'>): string {
  const { hasSeconds, fields } = parsed;
  const { second, minute, hour, dayOfMonth, month, dayOfWeek } = fields;

  // 高频步长直觉表达
  if (
    hasSeconds &&
    !second.wildcard &&
    /^\*\/(\d+)$/.test(second.raw) &&
    minute.wildcard &&
    hour.wildcard &&
    dayOfMonth.wildcard &&
    month.wildcard &&
    dayOfWeek.wildcard
  ) {
    return `每 ${Number(second.raw.slice(2))} 秒执行一次`;
  }

  if (
    (!hasSeconds || (second.values.length === 1 && second.values[0] === 0)) &&
    minute.wildcard &&
    hour.wildcard &&
    dayOfMonth.wildcard &&
    month.wildcard &&
    dayOfWeek.wildcard
  ) {
    return '每分钟执行一次';
  }

  if (
    (!hasSeconds || (second.values.length === 1 && second.values[0] === 0)) &&
    /^\*\/(\d+)$/.test(minute.raw) &&
    hour.wildcard &&
    dayOfMonth.wildcard &&
    month.wildcard &&
    dayOfWeek.wildcard
  ) {
    return `每 ${Number(minute.raw.slice(2))} 分钟执行一次`;
  }

  if (
    hasSeconds &&
    second.wildcard &&
    minute.wildcard &&
    hour.wildcard &&
    dayOfMonth.wildcard &&
    month.wildcard &&
    dayOfWeek.wildcard
  ) {
    return '每秒执行一次';
  }

  const parts: string[] = [];

  // 日期维度：月 + 日 / 周
  if (!month.wildcard) {
    parts.push(`每年 ${month.description}`);
  } else if (!dayOfMonth.wildcard && dayOfWeek.wildcard) {
    parts.push('每月');
  } else if (dayOfMonth.wildcard && !dayOfWeek.wildcard) {
    parts.push('每');
  } else if (dayOfMonth.wildcard && dayOfWeek.wildcard) {
    if (!hour.wildcard) parts.push('每天');
  }

  if (!dayOfMonth.wildcard && !dayOfWeek.wildcard) {
    parts.push(`${dayOfMonth.description}或${dayOfWeek.description}`);
  } else if (!dayOfMonth.wildcard) {
    parts.push(dayOfMonth.description);
  } else if (!dayOfWeek.wildcard) {
    const dowText = dayOfWeek.description;
    if (parts[parts.length - 1] === '每') {
      parts[parts.length - 1] = `每${dowText.startsWith('周') ? dowText : ` ${dowText}`}`;
    } else {
      parts.push(dowText);
    }
  }

  // 时间维度：时 + 分 + 秒
  const singleHour = !hour.wildcard && hour.values.length === 1;
  const singleMinute = !minute.wildcard && minute.values.length === 1;
  const singleSecond = !second.wildcard && second.values.length === 1;

  if (singleHour && singleMinute && (!hasSeconds || singleSecond)) {
    const timeStr = hasSeconds
      ? `${pad2(hour.values[0]!)}:${pad2(minute.values[0]!)}:${pad2(second.values[0]!)}`
      : `${pad2(hour.values[0]!)}:${pad2(minute.values[0]!)}`;
    parts.push(timeStr);
  } else {
    if (!hour.wildcard) parts.push(hour.description);
    else if (!minute.wildcard || (hasSeconds && !second.wildcard)) parts.push('每小时');

    if (!minute.wildcard) parts.push(minute.description);
    else if (!hour.wildcard) parts.push('每分钟');

    if (hasSeconds && !(singleSecond && second.values[0] === 0)) {
      parts.push(second.description);
    }
  }

  return `${parts.join(' ').replace(/\s+/g, ' ').trim()} 执行`;
}

/** 解析 5 位或 6 位 Cron 表达式（亦支持 @daily 等标准宏）。 */
export function parseCron(input: string): ParseCronResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: '请输入 Cron 表达式（支持 5 位或带秒 6 位格式）' };
  }

  const expanded = MACRO_EXPRESSIONS[trimmed.toLowerCase()] ?? trimmed;
  const tokens = expanded.split(/\s+/);

  if (tokens.length !== 5 && tokens.length !== 6) {
    return {
      ok: false,
      error: `字段数量无效：当前为 ${tokens.length} 位，仅支持标准 5 位（分 时 日 月 周）或 6 位（秒 分 时 日 月 周）`,
    };
  }

  const hasSeconds = tokens.length === 6;

  try {
    const secondRaw = hasSeconds ? tokens[0]! : '0';
    const minuteRaw = hasSeconds ? tokens[1]! : tokens[0]!;
    const hourRaw = hasSeconds ? tokens[2]! : tokens[1]!;
    const domRaw = hasSeconds ? tokens[3]! : tokens[2]!;
    const monthRaw = hasSeconds ? tokens[4]! : tokens[3]!;
    const dowRaw = hasSeconds ? tokens[5]! : tokens[4]!;

    const fields: Record<CronFieldKey, CronFieldSpec> = {
      second: parseField(secondRaw, 'second', '秒', 0, 59),
      minute: parseField(minuteRaw, 'minute', '分钟', 0, 59),
      hour: parseField(hourRaw, 'hour', '小时', 0, 23),
      dayOfMonth: parseField(domRaw, 'dayOfMonth', '日期', 1, 31),
      month: parseField(monthRaw, 'month', '月份', 1, 12, MONTH_ALIASES),
      dayOfWeek: parseField(dowRaw, 'dayOfWeek', '星期', 0, 6, DOW_ALIASES, true),
    };

    const base = { expression: expanded, hasSeconds, fields };
    return {
      ok: true,
      cron: { ...base, summary: describeCron(base) },
    };
  } catch (cause) {
    return {
      ok: false,
      error: cause instanceof Error ? cause.message : 'Cron 表达式语法错误',
    };
  }
}

function daysInMonth(year: number, month1To12: number): number {
  return new Date(year, month1To12, 0).getDate();
}

function findNextAtOrAfter(sortedValues: readonly number[], target: number): number | null {
  for (const v of sortedValues) {
    if (v >= target) return v;
  }
  return null;
}

function matchesDay(parsed: ParsedCron, year: number, month: number, day: number): boolean {
  const domField = parsed.fields.dayOfMonth;
  const dowField = parsed.fields.dayOfWeek;

  const domMatch = domField.values.includes(day);
  const dow = new Date(year, month - 1, day).getDay();
  const dowMatch = dowField.values.includes(dow);

  // Vixie Cron 标准语义：日与周均显式受限时取并集（OR），否则取交集（AND）
  if (!domField.wildcard && !dowField.wildcard) {
    return domMatch || dowMatch;
  }
  return domMatch && dowMatch;
}

/**
 * 精准推演未来 count 次触发时间（本地时区，跳步推进，跨月/跨年/闰年 2 月 29 日毫秒级求解）。
 */
export function getNextRuns(
  parsed: ParsedCron,
  count = 10,
  from: Date = new Date(),
  maxYearSpan = 20,
): Date[] {
  const limit = Math.max(0, Math.min(100, Math.floor(count)));
  if (limit === 0) return [];

  const results: Date[] = [];
  const startYear = from.getFullYear();
  const maxYear = startYear + Math.max(1, maxYearSpan);

  // 起点设为 from 之后的下一合法刻度（严格晚于 from）
  const cursor = new Date(from.getTime());
  cursor.setMilliseconds(0);
  if (parsed.hasSeconds) {
    cursor.setSeconds(cursor.getSeconds() + 1);
  } else {
    cursor.setSeconds(0);
    cursor.setMinutes(cursor.getMinutes() + 1);
  }

  let year = cursor.getFullYear();
  let month = cursor.getMonth() + 1;
  let day = cursor.getDate();
  let hour = cursor.getHours();
  let minute = cursor.getMinutes();
  let second = cursor.getSeconds();

  const months = parsed.fields.month.values;
  const hours = parsed.fields.hour.values;
  const minutes = parsed.fields.minute.values;
  const seconds = parsed.fields.second.values;

  let guard = 0;
  const MAX_ITERATIONS = 100_000;

  while (results.length < limit && year <= maxYear && guard < MAX_ITERATIONS) {
    guard += 1;

    // 1. 校验月份
    const nextMonth = findNextAtOrAfter(months, month);
    if (nextMonth === null) {
      year += 1;
      month = months[0]!;
      day = 1;
      hour = hours[0]!;
      minute = minutes[0]!;
      second = seconds[0]!;
      continue;
    }
    if (nextMonth !== month) {
      month = nextMonth;
      day = 1;
      hour = hours[0]!;
      minute = minutes[0]!;
      second = seconds[0]!;
      continue;
    }

    // 2. 校验日期（含闰年 2 月 29 日与当月天数）
    const maxDay = daysInMonth(year, month);
    if (day > maxDay) {
      month += 1;
      if (month > 12) {
        year += 1;
        month = 1;
      }
      day = 1;
      hour = hours[0]!;
      minute = minutes[0]!;
      second = seconds[0]!;
      continue;
    }

    if (!matchesDay(parsed, year, month, day)) {
      day += 1;
      hour = hours[0]!;
      minute = minutes[0]!;
      second = seconds[0]!;
      continue;
    }

    // 3. 校验小时
    const nextHour = findNextAtOrAfter(hours, hour);
    if (nextHour === null) {
      day += 1;
      hour = hours[0]!;
      minute = minutes[0]!;
      second = seconds[0]!;
      continue;
    }
    if (nextHour !== hour) {
      hour = nextHour;
      minute = minutes[0]!;
      second = seconds[0]!;
      continue;
    }

    // 4. 校验分钟
    const nextMinute = findNextAtOrAfter(minutes, minute);
    if (nextMinute === null) {
      hour += 1;
      minute = minutes[0]!;
      second = seconds[0]!;
      continue;
    }
    if (nextMinute !== minute) {
      minute = nextMinute;
      second = seconds[0]!;
      continue;
    }

    // 5. 校验秒
    const nextSecond = findNextAtOrAfter(seconds, second);
    if (nextSecond === null) {
      minute += 1;
      second = seconds[0]!;
      continue;
    }
    if (nextSecond !== second) {
      second = nextSecond;
      continue;
    }

    // 命中！构造日期对象并推进到下一刻度
    const hit = new Date(year, month - 1, day, hour, minute, second, 0);
    if (hit.getTime() > from.getTime()) {
      results.push(hit);
    }

    if (parsed.hasSeconds) {
      second += 1;
      if (second > 59) {
        second = 0;
        minute += 1;
      }
    } else {
      minute += 1;
      second = 0;
    }
    if (minute > 59) {
      minute = 0;
      hour += 1;
    }
    if (hour > 23) {
      hour = 0;
      day += 1;
    }
  }

  return results;
}

/** 格式化触发时间：YYYY-MM-DD HH:mm:ss 周X */
export function formatRunDate(date: Date): string {
  const y = date.getFullYear();
  const mo = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  const h = pad2(date.getHours());
  const mi = pad2(date.getMinutes());
  const s = pad2(date.getSeconds());
  const dow = DOW_NAMES[date.getDay()] ?? '';
  return `${y}-${mo}-${d} ${h}:${mi}:${s} ${dow}`;
}

/** 格式化距今倒计时（中文精确表达）。 */
export function formatCountdown(target: Date, now: Date = new Date()): string {
  const diffSec = Math.max(0, Math.floor((target.getTime() - now.getTime()) / 1000));
  if (diffSec === 0) return '即将触发';

  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} 天`);
  if (hours > 0) parts.push(`${hours} 小时`);
  if (minutes > 0) parts.push(`${minutes} 分`);
  if (seconds > 0 || parts.length === 0) parts.push(`${seconds} 秒`);

  return `${parts.slice(0, 3).join(' ')}后`;
}

/** 根据可视化字段构建器的字段值数组拼合规范 Cron 表达式。 */
export function composeCronExpression(
  parts: Record<CronFieldKey, string>,
  hasSeconds: boolean,
): string {
  const clean = (v: string) => v.trim() || '*';
  if (hasSeconds) {
    return [
      clean(parts.second),
      clean(parts.minute),
      clean(parts.hour),
      clean(parts.dayOfMonth),
      clean(parts.month),
      clean(parts.dayOfWeek),
    ].join(' ');
  }
  return [
    clean(parts.minute),
    clean(parts.hour),
    clean(parts.dayOfMonth),
    clean(parts.month),
    clean(parts.dayOfWeek),
  ].join(' ');
}
