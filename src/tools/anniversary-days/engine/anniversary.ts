import {
  addDaysToKey,
  daysBetweenKeys,
  isLeapYear,
  isValidDateKey,
  pad2,
  parseDateKey,
  todayKey,
} from '../../../shared/utils/dateKey';
import { createId } from '../../../shared/utils/id';

/** 纪念日 / 倒数日纯逻辑：正数计时、倒数、每年循环与闰年安全。 */

export type AnniversaryKind = 'count-up' | 'count-down';

export interface AnniversaryItem {
  id: string;
  title: string;
  /** 原始日期（YYYY-MM-DD） */
  date: string;
  kind: AnniversaryKind;
  /** 是否每年循环 */
  recurring: boolean;
  pinned: boolean;
  /** 分类标签（自由文本，如 纪念 / 生日 / 节日） */
  category: string;
}

export interface AnniversaryState {
  version: 1;
  items: AnniversaryItem[];
}

export const ANNIVERSARY_STORAGE_KEY = 'fengtools:anniversary-days';
export const ANNIVERSARY_CATEGORIES: readonly string[] = ['纪念', '生日', '节日', '重要', '其他'] as const;
export const MAX_ANNIVERSARIES = 200;

export function createEmptyAnniversaryState(): AnniversaryState {
  return { version: 1, items: [] };
}

/** 把任意数据收敛为合法纪念日列表。 */
export function sanitizeAnniversaryState(raw: unknown): AnniversaryState {
  if (!raw || typeof raw !== 'object') return createEmptyAnniversaryState();
  const source = raw as Record<string, unknown>;
  const rawItems = Array.isArray(source.items) ? source.items : [];
  const items: AnniversaryItem[] = [];
  const ids = new Set<string>();

  for (const entry of rawItems) {
    if (!entry || typeof entry !== 'object') continue;
    if (items.length >= MAX_ANNIVERSARIES) break;
    const item = entry as Record<string, unknown>;
    const title = typeof item.title === 'string' ? item.title.trim().slice(0, 30) : '';
    if (!title || !isValidDateKey(item.date)) continue;
    let id = typeof item.id === 'string' && item.id ? item.id : createId('anniversary');
    if (ids.has(id)) id = createId('anniversary');
    ids.add(id);
    items.push({
      id,
      title,
      date: item.date,
      kind: item.kind === 'count-down' ? 'count-down' : 'count-up',
      recurring: item.recurring === true,
      pinned: item.pinned === true,
      category:
        typeof item.category === 'string' && item.category.trim()
          ? item.category.trim().slice(0, 12)
          : '纪念',
    });
  }

  return { version: 1, items };
}

function annualCandidate(dateKey: string, year: number): string | null {
  const parsed = parseDateKey(dateKey);
  if (!parsed) return null;
  const month = parsed.getMonth() + 1;
  const day = parsed.getDate();
  // 2 月 29 日在平年安全落到 2 月 28 日，保证每年都有触发日。
  const safeDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
  return `${year}-${pad2(month)}-${pad2(safeDay)}`;
}

/**
 * 每年循环的下一次触发日（含今天）：
 * - 普通日期：今年的同日若已过去则取明年同日；
 * - 2 月 29 日：平年落到 2 月 28 日，闰年恢复 2 月 29 日。
 */
export function nextAnnualOccurrence(dateKey: string, today = todayKey()): string | null {
  const parsed = parseDateKey(dateKey);
  if (!parsed || !isValidDateKey(today)) return null;
  const todayYear = parseDateKey(today)!.getFullYear();
  for (let offset = 0; offset <= 8; offset += 1) {
    const candidate = annualCandidate(dateKey, todayYear + offset);
    if (candidate && candidate >= today) return candidate;
  }
  return null;
}

export type AnniversaryDirection = 'since' | 'until' | 'today' | 'past';

export interface AnniversaryStatus {
  /** 绝对值天数（today 为 0） */
  days: number;
  direction: AnniversaryDirection;
  /** 倒数日目标日 / 循环纪念日的下一次周年日 */
  nextDate: string | null;
  /** 目标日距今天数（today 为 0；无目标为 null） */
  untilNext: number | null;
}

/**
 * 计算某条记录相对今天的展示状态：
 * - count-up：从原始日期起已过天数（未来日期自动转成倒数）；
 * - count-down：距目标（循环则下一次周年）还有天数；非循环且已过期返回 past。
 */
export function resolveAnniversary(
  item: Pick<AnniversaryItem, 'date' | 'kind' | 'recurring'>,
  today = todayKey(),
): AnniversaryStatus {
  if (!isValidDateKey(item.date) || !isValidDateKey(today)) {
    return { days: 0, direction: 'today', nextDate: null, untilNext: null };
  }

  if (item.kind === 'count-up') {
    const elapsed = daysBetweenKeys(item.date, today);
    if (elapsed < 0) {
      return { days: -elapsed, direction: 'until', nextDate: item.date, untilNext: -elapsed };
    }
    const nextDate = item.recurring ? nextAnnualOccurrence(item.date, today) : null;
    return {
      days: elapsed,
      direction: 'since',
      nextDate,
      untilNext: nextDate ? daysBetweenKeys(today, nextDate) : null,
    };
  }

  const target = item.recurring ? nextAnnualOccurrence(item.date, today) : item.date;
  if (!target) {
    return { days: 0, direction: 'today', nextDate: null, untilNext: null };
  }
  const diff = daysBetweenKeys(today, target);
  if (diff > 0) return { days: diff, direction: 'until', nextDate: target, untilNext: diff };
  if (diff === 0) return { days: 0, direction: 'today', nextDate: target, untilNext: 0 };
  return { days: -diff, direction: 'past', nextDate: target, untilNext: diff };
}

/** 中文展示标签。 */
export function describeAnniversary(status: AnniversaryStatus): string {
  switch (status.direction) {
    case 'since':
      return `已过 ${status.days} 天`;
    case 'until':
      return `还有 ${status.days} 天`;
    case 'past':
      return `已过去 ${status.days} 天`;
    default:
      return '就是今天';
  }
}

/** 置顶优先；其余按临近程度（天数升序）排列。 */
export function sortAnniversaries(
  items: readonly AnniversaryItem[],
  today = todayKey(),
): AnniversaryItem[] {
  return [...items].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    const aStatus = resolveAnniversary(a, today);
    const bStatus = resolveAnniversary(b, today);
    if (aStatus.days !== bStatus.days) return aStatus.days - bStatus.days;
    return a.title.localeCompare(b.title, 'zh-Hans-CN');
  });
}

export function addAnniversary(
  state: AnniversaryState,
  input: Omit<AnniversaryItem, 'id'>,
  explicitId?: string,
): AnniversaryState {
  const title = input.title.trim().slice(0, 30);
  if (!title || !isValidDateKey(input.date) || state.items.length >= MAX_ANNIVERSARIES) return state;
  const id = explicitId && !state.items.some((item) => item.id === explicitId)
    ? explicitId
    : createId('anniversary');
  const item: AnniversaryItem = {
    id,
    title,
    date: input.date,
    kind: input.kind === 'count-down' ? 'count-down' : 'count-up',
    recurring: input.recurring === true,
    pinned: input.pinned === true,
    category: input.category.trim().slice(0, 12) || '纪念',
  };
  return { version: 1, items: [...state.items, item] };
}

export function updateAnniversary(
  state: AnniversaryState,
  id: string,
  patch: Partial<Omit<AnniversaryItem, 'id'>>,
): AnniversaryState {
  return {
    ...state,
    items: state.items.map((item) => {
      if (item.id !== id) return item;
      const title = patch.title === undefined ? item.title : patch.title.trim().slice(0, 30);
      return {
        ...item,
        title: title || item.title,
        date: patch.date !== undefined && isValidDateKey(patch.date) ? patch.date : item.date,
        kind: patch.kind ?? item.kind,
        recurring: patch.recurring ?? item.recurring,
        pinned: patch.pinned ?? item.pinned,
        category:
          patch.category === undefined ? item.category : patch.category.trim().slice(0, 12) || '纪念',
      };
    }),
  };
}

export function deleteAnniversary(state: AnniversaryState, id: string): AnniversaryState {
  return { ...state, items: state.items.filter((item) => item.id !== id) };
}

export function toggleAnniversaryPinned(state: AnniversaryState, id: string): AnniversaryState {
  return {
    ...state,
    items: state.items.map((item) =>
      item.id === id ? { ...item, pinned: !item.pinned } : item,
    ),
  };
}

/** 供测试与 UI 使用的“明天”日期键。 */
export function tomorrowKey(today = todayKey()): string {
  return addDaysToKey(today, 1);
}
