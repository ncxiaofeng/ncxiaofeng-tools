/** 舒尔特方格与视觉反应速度测试的纯逻辑工具。 */

export type SchulteSize = 3 | 4 | 5;
export type RandomSource = () => number;

export const SCHULTE_SIZES: readonly SchulteSize[] = [3, 4, 5] as const;
export const REACTION_ROUNDS = 5;

export interface ReactionStats {
  rounds: number;
  average: number;
  best: number;
}

export interface ReactionClickResult {
  early: boolean;
  /** 仅当未抢跑且点击发生在 ready 阶段时存在，单位毫秒 */
  elapsedMs?: number;
}

function defaultRandom(): number {
  try {
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      const buffer = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buffer);
      return buffer[0]! / 4294967296;
    }
  } catch {
    // 退回 Math.random
  }
  return Math.random();
}

export function shuffle<T>(items: readonly T[], rng: RandomSource = defaultRandom): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.min(index, Math.max(0, Math.floor(rng() * (index + 1))));
    [result[index], result[swapIndex]] = [result[swapIndex]!, result[index]!];
  }
  return result;
}

export function isSchulteSize(value: number): value is SchulteSize {
  return value === 3 || value === 4 || value === 5;
}

/** 生成 1..size² 的随机排列；数字即点击顺序。 */
export function generateSchulteGrid(size: SchulteSize, rng: RandomSource = defaultRandom): number[] {
  if (!isSchulteSize(size)) {
    throw new RangeError('舒尔特方格仅支持 3×3 / 4×4 / 5×5');
  }
  return shuffle(
    Array.from({ length: size * size }, (_, index) => index + 1),
    rng,
  );
}

/** 校验点击序列是否严格从 1 开始连续递增；返回应点击的下一个数字。 */
export function nextTarget(clickedCount: number, total: number): number | null {
  if (!Number.isInteger(clickedCount) || !Number.isInteger(total) || clickedCount < 0 || total < 1) {
    throw new RangeError('点击计数与总数必须为非负整数');
  }
  return clickedCount >= total ? null : clickedCount + 1;
}

/**
 * 反应测试点击判定：
 * - waiting 阶段点击 = 抢跑（early）。
 * - ready 阶段点击 = 有效成绩 elapsedMs。
 */
export function judgeReactionClick(
  phase: 'waiting' | 'ready',
  clickedAt: number,
  readyAt: number,
): ReactionClickResult {
  if (phase === 'waiting') return { early: true };
  if (!Number.isFinite(clickedAt) || !Number.isFinite(readyAt)) {
    return { early: true };
  }
  return { early: false, elapsedMs: Math.max(0, clickedAt - readyAt) };
}

/** 计算多轮反应速度的均值与最佳成绩（忽略非法值）。 */
export function reactionStats(times: readonly number[]): ReactionStats {
  const valid = times.filter((time) => Number.isFinite(time) && time >= 0);
  if (valid.length === 0) return { rounds: 0, average: 0, best: 0 };
  const total = valid.reduce((sum, time) => sum + time, 0);
  return {
    rounds: valid.length,
    average: total / valid.length,
    best: Math.min(...valid),
  };
}

/** 取最近一次最佳记录与当前成绩的较小值。 */
export function betterTime(previous: number | null, current: number): number {
  if (!Number.isFinite(current) || current < 0) return previous ?? 0;
  if (previous === null || !Number.isFinite(previous) || previous <= 0) return current;
  return Math.min(previous, current);
}
