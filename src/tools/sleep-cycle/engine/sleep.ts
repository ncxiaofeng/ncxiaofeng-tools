import { daysBetweenKeys, pad2, toDateKey } from '../../../shared/utils/dateKey';

/** 睡眠周期与呼吸训练纯逻辑：90 分钟周期、跨午夜双向推算与 4-7-8 / Box 呼吸。 */

export const SLEEP_CYCLE_MINUTES = 90;
export const SLEEP_CYCLES: readonly number[] = [4, 5, 6] as const;
export const BEST_SLEEP_CYCLES = 5;
export const DEFAULT_FALL_ASLEEP_MINUTES = 15;
export const MIN_FALL_ASLEEP_MINUTES = 0;
export const MAX_FALL_ASLEEP_MINUTES = 60;
export const SLEEP_CYCLE_STORAGE_KEY = 'fengtools:sleep-cycle';

export type SleepView = 'wake' | 'bed';
export type BreathingPatternId = '478' | 'box';

export interface SleepSettings {
  fallAsleepMinutes: number;
  view: SleepView;
  wakeTime: string;
  pattern: BreathingPatternId;
}

export interface BreathPhase {
  label: string;
  seconds: number;
  /** 引导圆的目标缩放 */
  scale: number;
}

export interface BreathingPattern {
  id: BreathingPatternId;
  name: string;
  description: string;
  phases: BreathPhase[];
}

export const BREATHING_PATTERNS: readonly BreathingPattern[] = [
  {
    id: '478',
    name: '4-7-8 呼吸',
    description: '吸气 4 秒 · 屏息 7 秒 · 呼气 8 秒',
    phases: [
      { label: '吸气', seconds: 4, scale: 1.35 },
      { label: '屏息', seconds: 7, scale: 1.35 },
      { label: '呼气', seconds: 8, scale: 0.72 },
    ],
  },
  {
    id: 'box',
    name: 'Box Breathing',
    description: '4-4-4-4 · 吸气 / 屏息 / 呼气 / 屏息',
    phases: [
      { label: '吸气', seconds: 4, scale: 1.35 },
      { label: '屏息', seconds: 4, scale: 1.35 },
      { label: '呼气', seconds: 4, scale: 0.72 },
      { label: '屏息', seconds: 4, scale: 0.72 },
    ],
  },
] as const;

export const BREATHING_PATTERN_MAP: Readonly<Record<BreathingPatternId, BreathingPattern>> =
  Object.fromEntries(BREATHING_PATTERNS.map((pattern) => [pattern.id, pattern])) as Record<
    BreathingPatternId,
    BreathingPattern
  >;

export const DEFAULT_SLEEP_SETTINGS: SleepSettings = {
  fallAsleepMinutes: DEFAULT_FALL_ASLEEP_MINUTES,
  view: 'wake',
  wakeTime: '07:00',
  pattern: '478',
};

export function clampFallAsleepMinutes(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_FALL_ASLEEP_MINUTES;
  return Math.min(
    MAX_FALL_ASLEEP_MINUTES,
    Math.max(MIN_FALL_ASLEEP_MINUTES, Math.round(value)),
  );
}

export function isValidTimeString(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function sanitizeSleepSettings(raw: unknown): SleepSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SLEEP_SETTINGS };
  const source = raw as Record<string, unknown>;
  const pattern = BREATHING_PATTERNS.some((item) => item.id === source.pattern)
    ? (source.pattern as BreathingPatternId)
    : DEFAULT_SLEEP_SETTINGS.pattern;
  return {
    fallAsleepMinutes: clampFallAsleepMinutes(Number(source.fallAsleepMinutes)),
    view: source.view === 'bed' ? 'bed' : 'wake',
    wakeTime: isValidTimeString(source.wakeTime) ? source.wakeTime : DEFAULT_SLEEP_SETTINGS.wakeTime,
    pattern,
  };
}

export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + Math.round(minutes * 60000));
}

export function formatHHMM(date: Date): string {
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

export function parseTimeString(value: string): { hours: number; minutes: number } | null {
  if (!isValidTimeString(value)) return null;
  const [hours, minutes] = value.split(':').map(Number);
  return { hours: hours!, minutes: minutes! };
}

/** 将 "HH:mm" 落到今天或明天（若今天该时刻已过）的 Date。 */
export function nextOccurrenceOfTime(time: string, now: Date): Date {
  const parsed = parseTimeString(time) ?? parseTimeString(DEFAULT_SLEEP_SETTINGS.wakeTime)!;
  const candidate = new Date(now);
  candidate.setHours(parsed.hours, parsed.minutes, 0, 0);
  if (candidate.getTime() <= now.getTime()) {
    candidate.setDate(candidate.getDate() + 1);
  }
  return candidate;
}

export interface SleepRecommendation {
  cycles: number;
  /** 唤醒时刻（wake 模式）或入睡时刻（bed 模式） */
  time: Date;
  /** 纯睡眠时长（不含入睡耗时） */
  sleepDurationMinutes: number;
  /** 4/5/6 周期中的推荐方案（5 周期） */
  isBest: boolean;
}

export interface WakePlan {
  /** 考虑入睡耗时后的实际入睡时刻 */
  sleepAt: Date;
  recommendations: SleepRecommendation[];
}

export interface BedPlan {
  /** 目标起床时刻 */
  wakeAt: Date;
  recommendations: SleepRecommendation[];
}

function buildRecommendations(
  cyclesList: readonly number[],
  timeForCycles: (cycles: number) => Date,
): SleepRecommendation[] {
  return cyclesList.map((cycles) => ({
    cycles,
    time: timeForCycles(cycles),
    sleepDurationMinutes: cycles * SLEEP_CYCLE_MINUTES,
    isBest: cycles === BEST_SLEEP_CYCLES,
  }));
}

/** “现在睡，几点醒”：sleepAt = 现在 + 入睡耗时；醒 = sleepAt + 周期 × 90 分钟（自动跨午夜）。 */
export function recommendWakeTimes(
  now: Date,
  fallAsleepMinutes = DEFAULT_FALL_ASLEEP_MINUTES,
  cyclesList: readonly number[] = SLEEP_CYCLES,
): WakePlan {
  const latency = clampFallAsleepMinutes(fallAsleepMinutes);
  const sleepAt = addMinutes(now, latency);
  return {
    sleepAt,
    recommendations: buildRecommendations(cyclesList, (cycles) =>
      addMinutes(sleepAt, cycles * SLEEP_CYCLE_MINUTES),
    ),
  };
}

/** “几点起，应该几点睡”：睡 = 起床 - 周期 × 90 分钟 - 入睡耗时（自动跨午夜）。 */
export function recommendBedTimes(
  wake: Date,
  fallAsleepMinutes = DEFAULT_FALL_ASLEEP_MINUTES,
  cyclesList: readonly number[] = SLEEP_CYCLES,
): BedPlan {
  const latency = clampFallAsleepMinutes(fallAsleepMinutes);
  return {
    wakeAt: wake,
    recommendations: buildRecommendations(cyclesList, (cycles) =>
      addMinutes(wake, -(cycles * SLEEP_CYCLE_MINUTES + latency)),
    ),
  };
}

export function sleepDurationLabel(minutes: number): string {
  const safe = Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : 0;
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (hours === 0) return `${rest} 分钟`;
  return rest === 0 ? `${hours} 小时` : `${hours} 小时 ${rest} 分钟`;
}

/** 相对今天的自然日标签（用于跨午夜时说明“今晚 / 明早 / 昨天”）。 */
export function relativeDayLabel(target: Date, now: Date): string {
  const diff = daysBetweenKeys(toDateKey(now), toDateKey(target));
  if (!Number.isFinite(diff)) return '';
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === 2) return '后天';
  if (diff === -1) return '昨天';
  if (diff > 1) return `${diff} 天后`;
  return `${-diff} 天前`;
}

export interface BreathingState {
  phaseIndex: number;
  phase: BreathPhase;
  /** 本轮呼吸计数（从 1 开始） */
  cycle: number;
  remainingSeconds: number;
  phaseProgress: number;
}

/** 根据已进行秒数计算当前呼吸阶段（循环播放）。 */
export function breathingStateAt(elapsedSeconds: number, pattern: BreathingPattern): BreathingState {
  const totalSeconds = pattern.phases.reduce((sum, phase) => sum + phase.seconds, 0);
  const safeElapsed = Number.isFinite(elapsedSeconds) && elapsedSeconds > 0 ? elapsedSeconds : 0;
  const cycle = Math.floor(safeElapsed / totalSeconds);
  let within = safeElapsed - cycle * totalSeconds;
  let phaseIndex = 0;
  for (let index = 0; index < pattern.phases.length; index += 1) {
    const phase = pattern.phases[index]!;
    if (within < phase.seconds) {
      phaseIndex = index;
      break;
    }
    within -= phase.seconds;
    phaseIndex = Math.min(index + 1, pattern.phases.length - 1);
  }
  const phase = pattern.phases[phaseIndex]!;
  return {
    phaseIndex,
    phase,
    cycle: cycle + 1,
    remainingSeconds: Math.max(1, Math.ceil(phase.seconds - within)),
    phaseProgress: Math.min(1, Math.max(0, within / phase.seconds)),
  };
}
