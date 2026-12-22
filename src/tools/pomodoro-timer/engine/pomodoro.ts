/** 番茄钟纯逻辑：模式时长、循环切换与时间格式化。 */

export type PomodoroMode = 'focus' | 'short-break' | 'long-break';

export interface PomodoroModeMeta {
  id: PomodoroMode;
  label: string;
  seconds: number;
}

export const POMODORO_MODES: readonly PomodoroModeMeta[] = [
  { id: 'focus', label: '专注', seconds: 25 * 60 },
  { id: 'short-break', label: '短休', seconds: 5 * 60 },
  { id: 'long-break', label: '长休', seconds: 15 * 60 },
] as const;

export const LONG_BREAK_INTERVAL = 4;

export const POMODORO_MODE_MAP: Readonly<Record<PomodoroMode, PomodoroModeMeta>> = Object.fromEntries(
  POMODORO_MODES.map((mode) => [mode.id, mode]),
) as Record<PomodoroMode, PomodoroModeMeta>;

export function getPomodoroSeconds(mode: PomodoroMode): number {
  return POMODORO_MODE_MAP[mode]?.seconds ?? POMODORO_MODE_MAP.focus.seconds;
}

/**
 * 计算一次倒计时结束后的下一模式。
 * completedFocusSessions 为“包含刚完成的这一次”的累计专注次数：
 * 每完成 4 次专注进入长休，其余进入短休；任何休息结束回到专注。
 */
export function nextPomodoroMode(
  mode: PomodoroMode,
  completedFocusSessions: number,
  interval = LONG_BREAK_INTERVAL,
): PomodoroMode {
  if (mode !== 'focus') return 'focus';
  if (interval < 1 || !Number.isFinite(interval)) return 'short-break';
  if (completedFocusSessions > 0 && completedFocusSessions % interval === 0) return 'long-break';
  return 'short-break';
}

/** 当前循环中的第几个专注（1..interval）。 */
export function cyclePosition(completedFocusSessions: number, interval = LONG_BREAK_INTERVAL): number {
  if (!Number.isFinite(completedFocusSessions) || completedFocusSessions < 0) return 1;
  if (interval < 1) return 1;
  return (Math.floor(completedFocusSessions) % interval) + 1;
}

/** 已完成的当前循环内番茄数（长休重置为 0）。 */
export function completedInCycle(completedFocusSessions: number, interval = LONG_BREAK_INTERVAL): number {
  if (!Number.isFinite(completedFocusSessions) || completedFocusSessions < 0 || interval < 1) return 0;
  return Math.floor(completedFocusSessions) % interval;
}

/** 将剩余秒数格式化为 mm:ss；非法输入回退 00:00。 */
export function formatPomodoroTime(seconds: number): string {
  const safe = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const minutes = Math.floor(safe / 60);
  const rest = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

/** 已进行比例 0..1（用于环形进度）。 */
export function pomodoroProgress(remaining: number, total: number): number {
  if (!Number.isFinite(remaining) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - remaining / total));
}
