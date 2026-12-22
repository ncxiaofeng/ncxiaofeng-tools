/** 理财计算纯逻辑：复利定投、分期真实年化 APR（IRR 反推）、比价与电费估算。 */

export interface CompoundInput {
  /** 一次性本金（元） */
  principal: number;
  /** 每月定投（元，月末投入） */
  monthlyContribution: number;
  /** 年化收益率（百分比，如 8 表示 8%） */
  annualRatePct: number;
  /** 年限（允许小数，按整月复利） */
  years: number;
}

export interface CompoundYearRow {
  year: number;
  balance: number;
  contributed: number;
  interest: number;
}

export interface CompoundResult {
  finalAmount: number;
  totalInvested: number;
  totalInterest: number;
  months: number;
  years: CompoundYearRow[];
}

export const MAX_FINANCE_YEARS = 80;
export const MAX_FINANCE_AMOUNT = 1_000_000_000_000;

function assertAmount(value: number, label: string, allowZero = true): void {
  if (!Number.isFinite(value) || value < 0 || value > MAX_FINANCE_AMOUNT || (!allowZero && value <= 0)) {
    throw new Error(`${label}必须是有效的${allowZero ? '非负' : '正'}数`);
  }
}

/**
 * 复利与定投：按月复利，每月末先计息再加入当月定投。
 * 期末总额 = 本金 × (1+i)^n + 定投 × ((1+i)^n − 1) / i，i = 年化 / 12。
 */
export function calcCompound(input: CompoundInput): CompoundResult {
  assertAmount(input.principal, '本金');
  assertAmount(input.monthlyContribution, '每月定投');
  assertAmount(input.years, '年限', false);
  if (input.years > MAX_FINANCE_YEARS) throw new Error(`年限不能超过 ${MAX_FINANCE_YEARS} 年`);
  if (!Number.isFinite(input.annualRatePct) || input.annualRatePct < -100 || input.annualRatePct > 1000) {
    throw new Error('年化收益率必须在 -100% 到 1000% 之间');
  }

  const months = Math.max(1, Math.round(input.years * 12));
  const monthlyRate = input.annualRatePct / 100 / 12;
  let balance = input.principal;
  let contributed = input.principal;
  const years: CompoundYearRow[] = [];

  for (let month = 1; month <= months; month += 1) {
    balance = balance * (1 + monthlyRate) + input.monthlyContribution;
    contributed += input.monthlyContribution;
    if (month % 12 === 0 || month === months) {
      years.push({
        year: month / 12,
        balance,
        contributed,
        interest: balance - contributed,
      });
    }
  }

  return {
    finalAmount: balance,
    totalInvested: contributed,
    totalInterest: balance - contributed,
    months,
    years,
  };
}

export interface AprInput {
  /** 借款总额 P */
  principal: number;
  /** 每期等额还款额 A */
  payment: number;
  /** 期数 n（按月） */
  periods: number;
}

export interface AprResult {
  /** 月利率（小数，如 0.01 表示 1%） */
  monthlyRate: number;
  /** 名义年化 = 12 × 月利率（小数） */
  nominalApr: number;
  /** 有效年化 = (1 + 月利率)^12 − 1（小数） */
  effectiveApr: number;
  totalRepayment: number;
  totalInterest: number;
}

/** 等额本息现值：PV(r) = A × (1 − (1+r)^−n) / r，r → 0 时为 A × n。 */
export function presentValue(payment: number, periods: number, monthlyRate: number): number {
  if (monthlyRate === 0) return payment * periods;
  return (payment * (1 - Math.pow(1 + monthlyRate, -periods))) / monthlyRate;
}

/**
 * 分期真实年化 APR（IRR 反推）：求解 P = A × (1 − (1+r)^−n) / r。
 * 使用二分法在 r ∈ [0, 上限] 上单调求根，精度远高于 0.01%。
 * 当 A × n = P 时月利率为 0；当 A × n < P 时不存在非负利率解，抛错。
 */
export function calcApr(input: AprInput): AprResult {
  const principal = input.principal;
  const payment = input.payment;
  const periods = input.periods;
  if (!Number.isFinite(principal) || principal <= 0) throw new Error('借款总额必须大于 0');
  if (!Number.isFinite(payment) || payment <= 0) throw new Error('每期还款额必须大于 0');
  if (!Number.isFinite(periods) || periods < 1 || !Number.isInteger(periods)) {
    throw new Error('期数必须是大于等于 1 的整数');
  }
  const totalRepayment = payment * periods;
  const tolerance = 1e-10 * Math.max(1, principal);
  if (totalRepayment < principal - tolerance) {
    throw new Error('每期还款额 × 期数小于借款总额，无法反推非负利率，请检查输入');
  }
  if (Math.abs(totalRepayment - principal) <= tolerance) {
    return {
      monthlyRate: 0,
      nominalApr: 0,
      effectiveApr: 0,
      totalRepayment,
      totalInterest: totalRepayment - principal,
    };
  }

  // PV(r) 随 r 严格递减：PV(0) = A·n > P，随着 r 增大趋于 0。
  let low = 0;
  let high = 1;
  let guard = 0;
  while (presentValue(payment, periods, high) > principal && guard < 40) {
    high *= 2;
    guard += 1;
  }
  if (presentValue(payment, periods, high) > principal) {
    throw new Error('无法求解月利率，请检查输入参数');
  }
  for (let iteration = 0; iteration < 200; iteration += 1) {
    const mid = (low + high) / 2;
    if (presentValue(payment, periods, mid) > principal) low = mid;
    else high = mid;
  }
  const monthlyRate = (low + high) / 2;
  return {
    monthlyRate,
    nominalApr: monthlyRate * 12,
    effectiveApr: Math.pow(1 + monthlyRate, 12) - 1,
    totalRepayment,
    totalInterest: totalRepayment - principal,
  };
}

export interface PriceItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  unit: string;
}

export interface PriceComparisonRow extends PriceItem {
  unitPrice: number;
  unitPriceLabel: string;
  isBest: boolean;
}

/**
 * 多规格商品比价：按 价格 / 数量 计算单位单价并升序排列，
 * 单价最低（并列则全部）标记为最划算项。
 */
export function compareUnitPrices(items: readonly PriceItem[]): PriceComparisonRow[] {
  const valid = items.filter(
    (item) => Number.isFinite(item.price) && item.price > 0 && Number.isFinite(item.quantity) && item.quantity > 0,
  );
  if (valid.length === 0) return [];
  const rows = valid.map((item) => ({
    ...item,
    unitPrice: item.price / item.quantity,
  }));
  const best = Math.min(...rows.map((row) => row.unitPrice));
  const epsilon = 1e-12;
  return rows
    .map((row) => ({
      ...row,
      unitPriceLabel: `${row.unitPrice.toFixed(4)} 元/${row.unit || '单位'}`,
      isBest: Math.abs(row.unitPrice - best) <= epsilon * Math.max(1, best),
    }))
    .sort((a, b) => a.unitPrice - b.unitPrice || a.name.localeCompare(b.name));
}

export interface ElectricityInput {
  /** 电器功率（瓦） */
  watts: number;
  /** 每日使用小时数 */
  hoursPerDay: number;
  /** 电价（元 / 千瓦时） */
  pricePerKwh: number;
  /** 每月天数，默认 30 */
  daysPerMonth?: number;
}

export interface ElectricityResult {
  dailyKwh: number;
  dailyCost: number;
  monthlyKwh: number;
  monthlyCost: number;
  yearlyKwh: number;
  yearlyCost: number;
}

export function estimateElectricity(input: ElectricityInput): ElectricityResult {
  assertAmount(input.watts, '功率');
  assertAmount(input.hoursPerDay, '每日小时数');
  assertAmount(input.pricePerKwh, '电价');
  const daysPerMonth = input.daysPerMonth ?? 30;
  if (!Number.isFinite(daysPerMonth) || daysPerMonth <= 0 || daysPerMonth > 31) {
    throw new Error('每月天数必须在 1–31 之间');
  }
  if (input.watts > 1_000_000) throw new Error('功率超出合理范围');
  if (input.hoursPerDay > 24) throw new Error('每日使用小时数不能超过 24');
  if (input.pricePerKwh > 1000) throw new Error('电价超出合理范围');

  const dailyKwh = (input.watts / 1000) * input.hoursPerDay;
  const dailyCost = dailyKwh * input.pricePerKwh;
  return {
    dailyKwh,
    dailyCost,
    monthlyKwh: dailyKwh * daysPerMonth,
    monthlyCost: dailyCost * daysPerMonth,
    yearlyKwh: dailyKwh * 365,
    yearlyCost: dailyCost * 365,
  };
}
