/** BMI / BMR / TDEE 纯逻辑：Mifflin-St Jeor 公式、5 档活动系数与中 / WHO 分级。 */

export type Sex = 'male' | 'female';
export type ActivityId = 'sedentary' | 'light' | 'moderate' | 'active' | 'very-active';
export type BmiStandard = 'cn' | 'who';
export type BmiLevel = 'underweight' | 'normal' | 'overweight' | 'obese';

export interface ActivityLevel {
  id: ActivityId;
  label: string;
  /** 活动系数 */
  factor: number;
  description: string;
}

export const ACTIVITY_LEVELS: readonly ActivityLevel[] = [
  { id: 'sedentary', label: '久坐少动', factor: 1.2, description: '几乎不运动，办公室久坐' },
  { id: 'light', label: '轻度活动', factor: 1.375, description: '每周 1–3 天轻度运动' },
  { id: 'moderate', label: '中度活动', factor: 1.55, description: '每周 3–5 天中等强度运动' },
  { id: 'active', label: '高度活动', factor: 1.725, description: '每周 6–7 天高强度运动' },
  { id: 'very-active', label: '极高活动', factor: 1.9, description: '体力劳动或每天高强度训练' },
] as const;

export const ACTIVITY_LEVEL_MAP: Readonly<Record<ActivityId, ActivityLevel>> = Object.fromEntries(
  ACTIVITY_LEVELS.map((level) => [level.id, level]),
) as Record<ActivityId, ActivityLevel>;

export const SEX_LABELS: Readonly<Record<Sex, string>> = { male: '男', female: '女' };

export interface BmiCategory {
  id: BmiLevel;
  label: string;
  /** 区间描述（下半开区间） */
  range: string;
}

/** 中国成人标准（18.5 / 24 / 28） */
export const CN_BMI_CATEGORIES: readonly BmiCategory[] = [
  { id: 'underweight', label: '偏瘦', range: 'BMI < 18.5' },
  { id: 'normal', label: '正常', range: '18.5 ≤ BMI < 24' },
  { id: 'overweight', label: '超重', range: '24 ≤ BMI < 28' },
  { id: 'obese', label: '肥胖', range: 'BMI ≥ 28' },
] as const;

/** WHO 标准（18.5 / 25 / 30） */
export const WHO_BMI_CATEGORIES: readonly BmiCategory[] = [
  { id: 'underweight', label: '偏瘦', range: 'BMI < 18.5' },
  { id: 'normal', label: '正常', range: '18.5 ≤ BMI < 25' },
  { id: 'overweight', label: '超重', range: '25 ≤ BMI < 30' },
  { id: 'obese', label: '肥胖', range: 'BMI ≥ 30' },
] as const;

export const BMI_CUTOFFS: Readonly<Record<BmiStandard, { under: number; overweight: number; obese: number }>> = {
  cn: { under: 18.5, overweight: 24, obese: 28 },
  who: { under: 18.5, overweight: 25, obese: 30 },
};

export const BMI_STANDARD_LABELS: Readonly<Record<BmiStandard, string>> = {
  cn: '中国标准',
  who: 'WHO 标准',
};

function assertPositive(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${label}必须是大于 0 的数值`);
}

/**
 * Mifflin-St Jeor 公式：
 * 男 10w + 6.25h − 5a + 5；女 10w + 6.25h − 5a − 161（w=kg，h=cm，a=岁）。
 */
export function calcBmr(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  assertPositive(weightKg, '体重');
  assertPositive(heightCm, '身高');
  assertPositive(age, '年龄');
  if (heightCm > 300) throw new Error('身高超出合理范围');
  if (age > 150) throw new Error('年龄超出合理范围');
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === 'male' ? base + 5 : base - 161;
}

/** 每日总能量消耗 TDEE = BMR × 活动系数。 */
export function calcTdee(bmr: number, activity: ActivityId | number): number {
  assertPositive(bmr, 'BMR');
  const factor =
    typeof activity === 'number' ? activity : (ACTIVITY_LEVEL_MAP[activity]?.factor ?? NaN);
  if (!Number.isFinite(factor) || factor <= 0) throw new Error('活动系数无效');
  return bmr * factor;
}

/** BMI = 体重(kg) / 身高(m)^2 */
export function calcBmi(weightKg: number, heightCm: number): number {
  assertPositive(weightKg, '体重');
  assertPositive(heightCm, '身高');
  const meters = heightCm / 100;
  return weightKg / (meters * meters);
}

export function classifyBmi(bmi: number, standard: BmiStandard = 'cn'): BmiCategory {
  if (!Number.isFinite(bmi) || bmi <= 0) throw new Error('BMI 必须是大于 0 的数值');
  const cutoffs = BMI_CUTOFFS[standard];
  const categories = standard === 'cn' ? CN_BMI_CATEGORIES : WHO_BMI_CATEGORIES;
  if (bmi < cutoffs.under) return { ...categories[0]! };
  if (bmi < cutoffs.overweight) return { ...categories[1]! };
  if (bmi < cutoffs.obese) return { ...categories[2]! };
  return { ...categories[3]! };
}

export interface HealthyWeightRange {
  standard: BmiStandard;
  minKg: number;
  maxKg: number;
  /** BMI 区间说明 */
  bmiRange: string;
}

/**
 * 身高对应的健康体重区间：
 * 中国标准 BMI ∈ [18.5, 24)，WHO 标准 BMI ∈ [18.5, 25)。
 */
export function healthyWeightRange(heightCm: number, standard: BmiStandard = 'cn'): HealthyWeightRange {
  assertPositive(heightCm, '身高');
  const meters = heightCm / 100;
  const cutoffs = BMI_CUTOFFS[standard];
  return {
    standard,
    minKg: cutoffs.under * meters * meters,
    maxKg: cutoffs.overweight * meters * meters,
    bmiRange: `${cutoffs.under} ≤ BMI < ${cutoffs.overweight}`,
  };
}

/** 当前 BMI 在仪表盘上的位置（0–1 映射 15–40），用于可视化。 */
export function bmiGaugeRatio(bmi: number): number {
  if (!Number.isFinite(bmi)) return 0;
  return Math.min(1, Math.max(0, (bmi - 15) / 25));
}
