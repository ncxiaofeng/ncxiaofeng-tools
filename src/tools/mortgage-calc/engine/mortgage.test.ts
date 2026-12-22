import { describe, expect, it } from 'vitest';
import {
  calcCombination,
  calcPlan,
  calcPrepayment,
  type MortgageInput,
} from './mortgage';

const annuity: MortgageInput = {
  principal: 1_000_000,
  annualRate: 4.2,
  months: 360,
  method: 'equal-principal-interest',
};

describe('mortgage-calc 房贷计算引擎', () => {
  it('等额本息：100 万 / 4.2% / 30 年月供与总额正确', () => {
    const plan = calcPlan(annuity);

    // 由契约公式 P*r*(1+r)^n/((1+r)^n-1) 精确推导 ≈ 4890.17
    // （规格文档中的 4879.63 为近似参考值，与公式略有出入）
    expect(plan.firstPayment).toBeCloseTo(4890.17, 1);
    expect(plan.rows).toHaveLength(360);
    expect(plan.rows[0]!.month).toBe(1);
    expect(plan.rows[359]!.month).toBe(360);

    // 末期抹平尾差，剩余本金精确归零
    expect(plan.rows[359]!.balance).toBe(0);
    expect(plan.totalInterest).toBeGreaterThan(0);
    expect(plan.totalPayment).toBeCloseTo(plan.totalInterest + 1_000_000, 6);

    // 除末期因抹平尾差外，每期还款额固定
    for (let i = 0; i < 359; i += 1) {
      expect(plan.rows[i]!.payment).toBeCloseTo(plan.firstPayment, 6);
    }
  });

  it('等额本金：每期本金固定、月供逐月递减、末期余额归零', () => {
    const plan = calcPlan({ ...annuity, method: 'equal-principal', months: 12 });
    expect(plan.rows).toHaveLength(12);
    expect(plan.rows[0]!.payment).toBeGreaterThan(plan.rows[11]!.payment);

    const fixedPrincipal = 1_000_000 / 12;
    for (let i = 0; i < 11; i += 1) {
      expect(plan.rows[i]!.principal).toBeCloseTo(fixedPrincipal, 6);
    }
    expect(plan.rows[11]!.balance).toBe(0);
    expect(plan.rows[11]!.principal).toBeCloseTo(fixedPrincipal, 6);
    expect(plan.totalInterest).toBeGreaterThan(0);
  });

  it('零利率：无利息，本金等额分摊', () => {
    const plan = calcPlan({ ...annuity, annualRate: 0, months: 12 });
    expect(plan.firstPayment).toBeCloseTo(1_000_000 / 12, 6);
    expect(plan.totalInterest).toBe(0);
    expect(plan.rows.every((row) => row.interest === 0)).toBe(true);
    expect(plan.rows[11]!.balance).toBe(0);
    expect(plan.totalPayment).toBeCloseTo(1_000_000, 6);
  });

  it('参数校验：本金、利率、期数非法时抛出错误', () => {
    expect(() => calcPlan({ ...annuity, principal: 0 })).toThrow('贷款金额必须大于 0');
    expect(() => calcPlan({ ...annuity, annualRate: -1 })).toThrow('年利率不能为负');
    expect(() => calcPlan({ ...annuity, months: 0 })).toThrow('贷款期数必须为正整数');
    expect(() => calcPlan({ ...annuity, months: 3.5 })).toThrow('贷款期数必须为正整数');
  });

  it('提前还贷（缩短年限）：节省利息且新期数小于原期数', () => {
    const result = calcPrepayment({
      base: annuity,
      prepayMonth: 60,
      prepayAmount: 200_000,
      strategy: 'shorten-term',
    });

    expect(result.savedInterest).toBeGreaterThan(0);
    expect(result.newMonths).toBeLessThan(annuity.months);
    expect(result.newMonths).toBe(result.plan.rows.length);
    expect(result.plan.rows[result.plan.rows.length - 1]!.balance).toBe(0);
    expect(result.newRemainingInterest).toBeLessThan(result.originalRemainingInterest);
  });

  it('提前还贷（减少月供）：新月供下降且期数不变', () => {
    const original = calcPlan(annuity);
    const result = calcPrepayment({
      base: annuity,
      prepayMonth: 60,
      prepayAmount: 200_000,
      strategy: 'reduce-payment',
    });

    expect(result.savedInterest).toBeGreaterThan(0);
    expect(result.newMonthlyPayment).toBeLessThan(original.firstPayment);
    expect(result.newMonths).toBe(annuity.months);
    expect(result.plan.rows[result.plan.rows.length - 1]!.balance).toBe(0);
  });

  it('提前还贷：第 1 期前还款时无已还期，全部按新计划重建', () => {
    const result = calcPrepayment({
      base: annuity,
      prepayMonth: 1,
      prepayAmount: 100_000,
      strategy: 'reduce-payment',
    });
    expect(result.plan.rows[0]!.month).toBe(1);
    expect(result.plan.rows[result.plan.rows.length - 1]!.balance).toBe(0);
    expect(result.savedInterest).toBeGreaterThan(0);
  });

  it('组合贷：按月对齐逐项相加，短的一侧补零', () => {
    const fund: MortgageInput = {
      principal: 500_000,
      annualRate: 3.1,
      months: 240,
      method: 'equal-principal-interest',
    };
    const a = calcPlan(annuity);
    const b = calcPlan(fund);
    const combo = calcCombination(annuity, fund);

    expect(combo.rows).toHaveLength(360);
    expect(combo.rows[0]!.payment).toBeCloseTo(a.rows[0]!.payment + b.rows[0]!.payment, 6);
    expect(combo.rows[0]!.interest).toBeCloseTo(a.rows[0]!.interest + b.rows[0]!.interest, 6);
    // 超过公积金贷款期数后，公积金部分为零行
    expect(combo.rows[240]!.payment).toBeCloseTo(a.rows[240]!.payment, 6);
    expect(combo.totalInterest).toBeCloseTo(a.totalInterest + b.totalInterest, 6);
    expect(combo.rows[359]!.balance).toBe(0);
  });
});
