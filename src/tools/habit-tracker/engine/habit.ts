import {
  addDaysToKey,
  daysBetweenKeys,
  isValidDateKey,
  todayKey,
  weekdayIndex,
} from '../../../shared/utils/dateKey';
import { createId } from '../../../shared/utils/id';

/** 习惯打卡纯逻辑：连胜、完成率、52 周热力图与数据收敛。 */

export interface Habit {
  id: string;
  name: string;
  /** 色标（#RRGGBB） */
  color: string;
  createdAt: string;
  archived: boolean;
}

export interface HabitState {
  version: 1;
  habits: Habit[];
  /** habitId → 已打卡日期键（唯一、升序，不重复） */
  checkins: Record<string, string[]>;
}

export const HABIT_COLORS: readonly string[] = [
  '#D93829',
  '#E07A2F',
  '#D9A62B',
  '#3F8F5B',
  '#2F7F8F',
  '#3D6FB0',
  '#6F5AA8',
  '#B2536E',
] as const;

export const HABIT_STORAGE_KEY = 'fengtools:habit-tracker';
export const MAX_HABITS = 50;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function createEmptyHabitState(): HabitState {
  return { version: 1, habits: [], checkins: {} };
}

function cleanDateList(raw: unknown, today: string): string[] {
  if (!Array.isArray(raw)) return [];
  const unique = new Set<string>();
  for (const item of raw) {
    if (isValidDateKey(item) && item <= today) unique.add(item);
  }
  return [...unique].sort();
}

/** 把任意 localStorage 数据收敛为合法状态：坏字段回落默认值，坏 JSON 已在读取层兜底。 */
export function sanitizeHabitState(raw: unknown): HabitState {
  if (!raw || typeof raw !== 'object') return createEmptyHabitState();
  const source = raw as Record<string, unknown>;
  const today = todayKey();
  const rawHabits = Array.isArray(source.habits) ? source.habits : [];
  const habits: Habit[] = [];
  const ids = new Set<string>();

  for (const entry of rawHabits) {
    if (!entry || typeof entry !== 'object') continue;
    if (habits.length >= MAX_HABITS) break;
    const item = entry as Record<string, unknown>;
    const name = typeof item.name === 'string' ? item.name.trim().slice(0, 40) : '';
    if (!name) continue;
    let id = typeof item.id === 'string' && item.id ? item.id : createId('habit');
    if (ids.has(id)) id = createId('habit');
    ids.add(id);
    const color = typeof item.color === 'string' && HEX_COLOR.test(item.color)
      ? item.color
      : HABIT_COLORS[habits.length % HABIT_COLORS.length]!;
    const createdAt = isValidDateKey(item.createdAt) && item.createdAt <= today
      ? item.createdAt
      : today;
    habits.push({
      id,
      name,
      color,
      createdAt,
      archived: item.archived === true,
    });
  }

  const checkins: Record<string, string[]> = {};
  const rawCheckins = source.checkins && typeof source.checkins === 'object'
    ? (source.checkins as Record<string, unknown>)
    : {};
  for (const habit of habits) {
    checkins[habit.id] = cleanDateList(rawCheckins[habit.id], today);
  }

  return { version: 1, habits, checkins };
}

/** 未归档习惯优先，保持创建顺序稳定。 */
export function orderedHabits(state: HabitState): Habit[] {
  return [...state.habits].sort((a, b) => Number(a.archived) - Number(b.archived));
}

export function addHabit(
  state: HabitState,
  name: string,
  color: string,
  today = todayKey(),
  explicitId?: string,
): HabitState {
  const trimmed = name.trim().slice(0, 40);
  if (!trimmed || state.habits.length >= MAX_HABITS) return state;
  const id = explicitId && !state.habits.some((habit) => habit.id === explicitId)
    ? explicitId
    : createId('habit');
  const habit: Habit = {
    id,
    name: trimmed,
    color: HEX_COLOR.test(color) ? color : HABIT_COLORS[state.habits.length % HABIT_COLORS.length]!,
    createdAt: today,
    archived: false,
  };
  return {
    version: 1,
    habits: [...state.habits, habit],
    checkins: { ...state.checkins, [id]: [] },
  };
}

export function updateHabit(
  state: HabitState,
  id: string,
  patch: { name?: string; color?: string },
): HabitState {
  const nextName = patch.name === undefined ? undefined : patch.name.trim().slice(0, 40);
  return {
    ...state,
    habits: state.habits.map((habit) => {
      if (habit.id !== id) return habit;
      return {
        ...habit,
        name: nextName !== undefined && nextName ? nextName : habit.name,
        color: patch.color !== undefined && HEX_COLOR.test(patch.color) ? patch.color : habit.color,
      };
    }),
  };
}

export function setHabitArchived(state: HabitState, id: string, archived: boolean): HabitState {
  return {
    ...state,
    habits: state.habits.map((habit) =>
      habit.id === id ? { ...habit, archived } : habit,
    ),
  };
}

export function deleteHabit(state: HabitState, id: string): HabitState {
  const checkins = { ...state.checkins };
  delete checkins[id];
  return {
    version: 1,
    habits: state.habits.filter((habit) => habit.id !== id),
    checkins,
  };
}

/** 在指定日期打卡 / 取消打卡；未来日期（晚于今天）与未知习惯直接忽略。 */
export function toggleHabitDate(
  state: HabitState,
  habitId: string,
  dateKey: string,
  today = todayKey(),
): HabitState {
  if (!isValidDateKey(dateKey) || dateKey > today) return state;
  if (!state.habits.some((habit) => habit.id === habitId)) return state;
  const dates = state.checkins[habitId] ?? [];
  const next = dates.includes(dateKey)
    ? dates.filter((item) => item !== dateKey)
    : [...dates, dateKey].sort();
  return { ...state, checkins: { ...state.checkins, [habitId]: next } };
}

export function isChecked(state: HabitState, habitId: string, dateKey: string): boolean {
  return (state.checkins[habitId] ?? []).includes(dateKey);
}

export interface HabitStreaks {
  current: number;
  longest: number;
}

/**
 * 连胜计算：
 * - current：今天已打卡则从今天倒推；今天未打卡但昨天已打卡则从昨天倒推（宽容到当天结束前）；
 *   连续中断则归零。
 * - longest：全部历史中最长连续段。
 */
export function computeStreaks(dates: readonly string[], today = todayKey()): HabitStreaks {
  const valid = new Set(dates.filter((date) => isValidDateKey(date) && date <= today));
  if (valid.size === 0) return { current: 0, longest: 0 };

  const yesterday = addDaysToKey(today, -1);
  let cursor = valid.has(today) ? today : valid.has(yesterday) ? yesterday : null;
  let current = 0;
  while (cursor && valid.has(cursor)) {
    current += 1;
    cursor = addDaysToKey(cursor, -1);
  }

  const sorted = [...valid].sort();
  let longest = 1;
  let run = 1;
  for (let index = 1; index < sorted.length; index += 1) {
    if (daysBetweenKeys(sorted[index - 1]!, sorted[index]!) === 1) {
      run += 1;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  return { current, longest };
}

/** 区间完成率（含起止日期）；非法区间返回 0。 */
export function completionRate(
  dates: readonly string[],
  startKey: string,
  endKey: string,
): number {
  if (!isValidDateKey(startKey) || !isValidDateKey(endKey)) return 0;
  const span = daysBetweenKeys(startKey, endKey);
  if (Number.isNaN(span) || span < 0) return 0;
  const checked = new Set(dates.filter((date) => date >= startKey && date <= endKey));
  return checked.size / (span + 1);
}

/** 最近 N 天（默认 30）完成率，含今天。 */
export function completionRateLastDays(
  dates: readonly string[],
  today = todayKey(),
  days = 30,
): number {
  const safeDays = Math.max(1, Math.min(366, Math.floor(days)));
  if (!isValidDateKey(today)) return 0;
  return completionRate(dates, addDaysToKey(today, -(safeDays - 1)), today);
}

export interface HeatCell {
  date: string;
  done: boolean;
  future: boolean;
  /** 0 = 未完成 / 未来，4 = 已完成（预留 1–3 供未来多重量级扩展） */
  level: 0 | 1 | 2 | 3 | 4;
}

export interface Heatmap {
  /** 52 列，每列 7 天（周一 → 周日） */
  weeks: HeatCell[][];
  startKey: string;
  endKey: string;
  today: string;
  doneCount: number;
}

/**
 * 近 N 周热力图（默认 52 周 = 364 格），列对齐周一。
 * 当前周的剩余日期标记为 future 且不计入完成；未来日期不会显示为已完成。
 */
export function buildHeatmap(
  dates: readonly string[],
  today = todayKey(),
  weeks = 52,
): Heatmap {
  const safeWeeks = Math.max(1, Math.min(104, Math.floor(weeks)));
  const done = new Set(dates.filter((date) => isValidDateKey(date) && date <= today));
  const currentWeekStart = addDaysToKey(today, -weekdayIndex(today));
  const startKey = addDaysToKey(currentWeekStart, -(safeWeeks - 1) * 7);
  const cells: HeatCell[] = [];
  let doneCount = 0;

  for (let week = 0; week < safeWeeks; week += 1) {
    for (let day = 0; day < 7; day += 1) {
      const date = addDaysToKey(startKey, week * 7 + day);
      const future = date > today;
      const isDone = !future && done.has(date);
      if (isDone) doneCount += 1;
      cells.push({ date, done: isDone, future, level: isDone ? 4 : 0 });
    }
  }

  const grouped: HeatCell[][] = [];
  for (let week = 0; week < safeWeeks; week += 1) {
    grouped.push(cells.slice(week * 7, week * 7 + 7));
  }

  return {
    weeks: grouped,
    startKey,
    endKey: cells[cells.length - 1]?.date ?? today,
    today,
    doneCount,
  };
}
