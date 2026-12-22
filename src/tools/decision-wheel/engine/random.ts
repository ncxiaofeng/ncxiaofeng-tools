/**
 * 随机抽签引擎：所有随机数都来自 crypto.getRandomValues，不使用非加密伪随机源。
 * 包含转盘角度、抛硬币、多面骰子与区间不重复抽取的纯逻辑。
 */

export type RandomSource = () => number;
export type CoinSide = 'heads' | 'tails';

export const DICE_SIDES: readonly number[] = [4, 6, 8, 10, 12, 20] as const;
const UINT32_RANGE = 0x1_0000_0000;
const MAX_WHEEL_TURNS = 20;

function getCrypto(): Crypto {
  const cryptoObject = typeof globalThis === 'undefined' ? undefined : globalThis.crypto;
  if (!cryptoObject || typeof cryptoObject.getRandomValues !== 'function') {
    throw new Error('当前环境不支持 crypto.getRandomValues，无法进行安全随机抽取');
  }
  return cryptoObject;
}

export function secureRandomUint32(): number {
  const buffer = new Uint32Array(1);
  getCrypto().getRandomValues(buffer);
  return buffer[0]!;
}

/** 均匀分布的安全随机小数 [0, 1)。 */
export function secureRandomFloat(): number {
  return secureRandomUint32() / UINT32_RANGE;
}

/**
 * 拒绝采样以获得无偏整数 [min, max]。
 * 若未注入 rng，则严格使用 crypto.getRandomValues。
 */
export function secureRandomInt(
  minInclusive: number,
  maxInclusive: number,
  rng?: RandomSource,
): number {
  if (!Number.isInteger(minInclusive) || !Number.isInteger(maxInclusive)) {
    throw new Error('随机整数边界必须是整数');
  }
  if (minInclusive > maxInclusive) throw new RangeError('随机整数的最小值不能大于最大值');
  const range = maxInclusive - minInclusive + 1;
  if (range > UINT32_RANGE) throw new RangeError('随机范围超出 32 位安全上限');
  if (range === 1) return minInclusive;
  if (rng) {
    const value = Math.min(UINT32_RANGE - 1, Math.max(0, Math.floor(rng() * UINT32_RANGE)));
    return minInclusive + (value % range);
  }
  const limit = Math.floor(UINT32_RANGE / range) * range;
  let value = secureRandomUint32();
  while (value >= limit) value = secureRandomUint32();
  return minInclusive + (value % range);
}

/** 抛硬币：返回正面 heads 或反面 tails。 */
export function flipCoin(rng?: RandomSource): CoinSide {
  return secureRandomInt(0, 1, rng) === 0 ? 'heads' : 'tails';
}

/** 掷 D4–D20 多面骰子，返回 1..sides。 */
export function rollDie(sides: number, rng?: RandomSource): number {
  if (!Number.isInteger(sides) || sides < 4 || sides > 20) {
    throw new RangeError('骰子面数必须在 4–20 之间');
  }
  return secureRandomInt(1, sides, rng);
}

/** 从 [min, max] 中不重复抽取 count 个整数（随机顺序）。 */
export function drawUniqueNumbers(
  minInclusive: number,
  maxInclusive: number,
  count: number,
): number[] {
  if (!Number.isInteger(minInclusive) || !Number.isInteger(maxInclusive) || !Number.isInteger(count)) {
    throw new Error('区间与抽取数量必须是整数');
  }
  if (minInclusive > maxInclusive) throw new RangeError('区间最小值不能大于最大值');
  const range = maxInclusive - minInclusive + 1;
  if (count < 0) throw new RangeError('抽取数量不能为负数');
  if (count > range) throw new RangeError(`区间内只有 ${range} 个整数，无法抽取 ${count} 个不重复数字`);
  if (count === 0) return [];
  const picked = new Set<number>();
  while (picked.size < count) {
    picked.add(secureRandomInt(minInclusive, maxInclusive));
  }
  return [...picked];
}

export interface WheelTargetOptions {
  index: number;
  count: number;
  currentRotation?: number;
  turns?: number;
  /** 扇区内落点比例 0..1 的随机源；默认使用 crypto 安全随机。 */
  rng?: RandomSource;
}

/**
 * 转盘物理减速目标角度（顺时针为正，单位度）。
 * 最终指针将停在 index 对应扇区内部的随机位置，并额外旋转 turns 整圈。
 */
export function computeWheelTarget({
  index,
  count,
  currentRotation = 0,
  turns = 5,
  rng,
}: WheelTargetOptions): number {
  if (!Number.isInteger(count) || count < 2) throw new RangeError('转盘至少需要 2 个选项');
  if (!Number.isInteger(index) || index < 0 || index >= count) throw new RangeError('转盘选项索引越界');
  if (!Number.isFinite(currentRotation)) throw new RangeError('当前角度必须是有限数字');
  if (!Number.isFinite(turns) || turns < 0 || turns > MAX_WHEEL_TURNS) {
    throw new RangeError(`额外圈数必须在 0–${MAX_WHEEL_TURNS} 之间`);
  }
  const segment = 360 / count;
  const jitter = rng ? Math.min(1, Math.max(0, rng())) : secureRandomFloat();
  const localAngle = index * segment + segment * (0.15 + 0.7 * jitter);
  const desiredMod = ((-localAngle % 360) + 360) % 360;
  const currentMod = ((currentRotation % 360) + 360) % 360;
  const delta = ((desiredMod - currentMod) % 360 + 360) % 360;
  return currentRotation + Math.round(turns) * 360 + delta;
}
