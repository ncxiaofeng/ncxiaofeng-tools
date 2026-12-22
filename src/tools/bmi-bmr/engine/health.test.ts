import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_LEVELS,
  CN_BMI_CATEGORIES,
  WHO_BMI_CATEGORIES,
  bmiGaugeRatio,
  calcBmi,
  calcBmr,
  calcTdee,
  classifyBmi,
  healthyWeightRange,
} from './health';

describe('bmi-bmr 纯逻辑', () => {
  it('Mifflin-St Jeor：男 70kg / 175cm / 30 岁 → 1648.75 kcal', () => {
    expect(calcBmr('male', 70, 175, 30)).toBeCloseTo(1648.75, 10);
    // 10×70 + 6.25×175 − 5×30 + 5
    expect(calcBmr('male', 70, 175, 30)).toBe(10 * 70 + 6.25 * 175 - 5 * 30 + 5);
  });

  it('Mifflin-St Jeor：女 60kg / 165cm / 28 岁 → 1330.25 kcal', () => {
    // 600 + 1031.25 − 140 − 161
    expect(calcBmr('female', 60, 165, 28)).toBeCloseTo(1330.25, 10);
    expect(calcBmr('female', 60, 165, 28)).toBe(10 * 60 + 6.25 * 165 - 5 * 28 - 161);
  });

  it('5 档活动系数计算 TDEE', () => {
    expect(ACTIVITY_LEVELS.map((level) => level.factor)).toEqual([1.2, 1.375, 1.55, 1.725, 1.9]);
    const bmr = calcBmr('male', 70, 175, 30);
    expect(calcTdee(bmr, 'sedentary')).toBeCloseTo(1648.75 * 1.2, 10);
    expect(calcTdee(bmr, 'light')).toBeCloseTo(1648.75 * 1.375, 10);
    expect(calcTdee(bmr, 'moderate')).toBeCloseTo(1648.75 * 1.55, 10);
    expect(calcTdee(bmr, 'active')).toBeCloseTo(1648.75 * 1.725, 10);
    expect(calcTdee(bmr, 'very-active')).toBeCloseTo(1648.75 * 1.9, 10);
    expect(calcTdee(bmr, 1.55)).toBeCloseTo(1648.75 * 1.55, 10);
  });

  it('BMI 计算：70kg / 175cm ≈ 22.857', () => {
    expect(calcBmi(70, 175)).toBeCloseTo(22.857142857, 8);
    expect(calcBmi(50, 160)).toBeCloseTo(19.53125, 10);
  });

  it('中国标准分级边界：18.5 / 24 / 28', () => {
    expect(classifyBmi(18.49, 'cn').id).toBe('underweight');
    expect(classifyBmi(18.5, 'cn').id).toBe('normal');
    expect(classifyBmi(23.99, 'cn').id).toBe('normal');
    expect(classifyBmi(24, 'cn').id).toBe('overweight');
    expect(classifyBmi(27.99, 'cn').id).toBe('overweight');
    expect(classifyBmi(28, 'cn').id).toBe('obese');
    expect(classifyBmi(28, 'cn').range).toBe('BMI ≥ 28');
  });

  it('WHO 标准分级边界：18.5 / 25 / 30', () => {
    expect(classifyBmi(18.49, 'who').id).toBe('underweight');
    expect(classifyBmi(18.5, 'who').id).toBe('normal');
    expect(classifyBmi(24.99, 'who').id).toBe('normal');
    expect(classifyBmi(25, 'who').id).toBe('overweight');
    expect(classifyBmi(29.99, 'who').id).toBe('overweight');
    expect(classifyBmi(30, 'who').id).toBe('obese');
    expect(classifyBmi(30, 'who').range).toBe('BMI ≥ 30');
  });

  it('两套分级列表均覆盖 4 个等级', () => {
    expect(CN_BMI_CATEGORIES.map((item) => item.id)).toEqual(['underweight', 'normal', 'overweight', 'obese']);
    expect(WHO_BMI_CATEGORIES.map((item) => item.id)).toEqual(['underweight', 'normal', 'overweight', 'obese']);
  });

  it('健康体重区间按身高与标准计算', () => {
    const cn = healthyWeightRange(175, 'cn');
    expect(cn.minKg).toBeCloseTo(18.5 * 1.75 * 1.75, 10);
    expect(cn.maxKg).toBeCloseTo(24 * 1.75 * 1.75, 10);
    expect(cn.bmiRange).toContain('18.5');
    const who = healthyWeightRange(175, 'who');
    expect(who.maxKg).toBeCloseTo(25 * 1.75 * 1.75, 10);
    expect(who.maxKg).toBeGreaterThan(cn.maxKg);
  });

  it('非法输入抛错，BMI 仪表盘比例夹紧在 0–1', () => {
    expect(() => calcBmr('male', 0, 175, 30)).toThrow();
    expect(() => calcBmr('male', 70, 175, 0)).toThrow();
    expect(() => calcBmi(70, 0)).toThrow();
    expect(() => calcTdee(0, 'sedentary')).toThrow();
    expect(() => classifyBmi(0)).toThrow();
    expect(() => healthyWeightRange(0)).toThrow();
    expect(bmiGaugeRatio(10)).toBe(0);
    expect(bmiGaugeRatio(20)).toBeCloseTo(0.2, 10);
    expect(bmiGaugeRatio(100)).toBe(1);
  });
});
