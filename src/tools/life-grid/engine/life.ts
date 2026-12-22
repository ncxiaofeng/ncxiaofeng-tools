import {
  daysBetweenKeys,
  isValidDateKey,
  parseDateKey,
  todayKey,
} from '../../../shared/utils/dateKey';

/** 人生小格纯逻辑：周 / 月网格规模、已度过边界与百分比。 */

export const LIFE_WEEKS_PER_YEAR = 52;
export const LIFE_MONTHS_PER_YEAR = 12;
export const DEFAULT_LIFE_YEARS = 80;
export const MIN_LIFE_YEARS = 50;
export const MAX_LIFE_YEARS = 120;
export const LIFE_GRID_STORAGE_KEY = 'fengtools:life-grid';

export type LifeView = 'week' | 'month';
export type LifeCellState = 'elapsed' | 'remaining';

export interface LifeSettings {
  birthDate: string;
  lifeYears: number;
  view: LifeView;
}

export const DEFAULT_LIFE_SETTINGS: LifeSettings = {
  birthDate: '',
  lifeYears: DEFAULT_LIFE_YEARS,
  view: 'week',
};

export const LIFE_VIEWS: readonly { value: LifeView; label: string }[] = [
  { value: 'week', label: '周视图' },
  { value: 'month', label: '月视图' },
];

export function clampLifeYears(years: number): number {
  if (!Number.isFinite(years)) return DEFAULT_LIFE_YEARS;
  return Math.min(MAX_LIFE_YEARS, Math.max(MIN_LIFE_YEARS, Math.round(years)));
}

export function sanitizeLifeSettings(raw: unknown): LifeSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LIFE_SETTINGS };
  const source = raw as Record<string, unknown>;
  const birthDate = isValidDateKey(source.birthDate) ? source.birthDate : '';
  return {
    birthDate,
    lifeYears: clampLifeYears(Number(source.lifeYears)),
    view: source.view === 'month' ? 'month' : 'week',
  };
}

export interface LifeStats {
  lifeYears: number;
  totalWeeks: number;
  elapsedWeeks: number;
  remainingWeeks: number;
  totalMonths: number;
  elapsedMonths: number;
  remainingMonths: number;
  /** 预期寿命对应的完整天数（周网格 × 7） */
  totalDays: number;
  elapsedDays: number;
  ageYears: number;
  ageMonths: number;
  /** 0..1，按已度过周网格格数 / 总周数 */
  percentWeek: number;
  /** 0..1，按已度过月网格格数 / 总月数 */
  percentMonth: number;
}

function safeRatio(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(1, Math.max(0, part / total));
}

/**
 * 计算人生进度。
 * - 周：每个年龄按 52 周计，80 岁 = 4160 格；已度过周 = floor(已过天数 / 7)。
 * - 月：每个年龄按 12 个月计，80 岁 = 960 格；按完整自然月计（生日未到日不计入当月）。
 * - 出生日期在未来 → 全部为 0；超过预期寿命 → 已度过夹紧到总数，百分比 100%。
 */
export function computeLifeStats(
  birthDate: string,
  lifeYearsInput: number,
  today = todayKey(),
): LifeStats {
  const lifeYears = clampLifeYears(lifeYearsInput);
  const totalWeeks = lifeYears * LIFE_WEEKS_PER_YEAR;
  const totalMonths = lifeYears * LIFE_MONTHS_PER_YEAR;
  const totalDays = totalWeeks * 7;

  const base: LifeStats = {
    lifeYears,
    totalWeeks,
    elapsedWeeks: 0,
    remainingWeeks: totalWeeks,
    totalMonths,
    elapsedMonths: 0,
    remainingMonths: totalMonths,
    totalDays,
    elapsedDays: 0,
    ageYears: 0,
    ageMonths: 0,
    percentWeek: 0,
    percentMonth: 0,
  };

  if (!isValidDateKey(birthDate) || !isValidDateKey(today)) return base;
  const birth = parseDateKey(birthDate)!;
  const current = parseDateKey(today)!;

  const rawDays = daysBetweenKeys(birthDate, today);
  const elapsedDays = Math.max(0, rawDays);
  const elapsedWeeks = Math.min(totalWeeks, Math.floor(elapsedDays / 7));

  let ageMonths =
    (current.getFullYear() - birth.getFullYear()) * 12 +
    (current.getMonth() - birth.getMonth());
  if (current.getDate() < birth.getDate()) ageMonths -= 1;
  ageMonths = Math.min(totalMonths, Math.max(0, ageMonths));

  const percentWeek = safeRatio(elapsedWeeks, totalWeeks);
  const percentMonth = safeRatio(ageMonths, totalMonths);

  return {
    ...base,
    elapsedWeeks,
    remainingWeeks: totalWeeks - elapsedWeeks,
    elapsedMonths: ageMonths,
    remainingMonths: totalMonths - ageMonths,
    elapsedDays,
    ageYears: Math.floor(ageMonths / 12),
    ageMonths,
    percentWeek,
    percentMonth,
  };
}

/** 生成网格格子状态数组（顺序：逐行，从第 1 格到总数）；越界自动夹紧。 */
export function createLifeCells(total: number, elapsed: number): LifeCellState[] {
  const safeTotal = Number.isFinite(total) && total > 0 ? Math.floor(total) : 0;
  const safeElapsed = Number.isFinite(elapsed)
    ? Math.min(safeTotal, Math.max(0, Math.floor(elapsed)))
    : 0;
  return Array.from({ length: safeTotal }, (_, index) =>
    index < safeElapsed ? 'elapsed' : 'remaining',
  );
}

export function gridCellsForStats(stats: LifeStats, view: LifeView): number {
  return view === 'week' ? stats.totalWeeks : stats.totalMonths;
}

export function elapsedCellsForStats(stats: LifeStats, view: LifeView): number {
  return view === 'week' ? stats.elapsedWeeks : stats.elapsedMonths;
}

export function percentForStats(stats: LifeStats, view: LifeView): number {
  return view === 'week' ? stats.percentWeek : stats.percentMonth;
}

export function formatPercent(ratio: number): string {
  const safe = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  return `${(safe * 100).toFixed(2)}%`;
}
