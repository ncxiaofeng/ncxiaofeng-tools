/** 房贷计算引擎：纯 TypeScript，不依赖 React / DOM，可脱离浏览器单测。 */

export type RepayMethod = 'equal-principal-interest' | 'equal-principal';

export interface MortgageInput {
  /** 贷款本金（元） */
  principal: number;
  /** 年利率（百分数，例如 4.2 表示 4.2%） */
  annualRate: number;
  /** 贷款期数（月） */
  months: number;
  method: RepayMethod;
}

export interface PaymentRow {
  month: number;
  payment: number;
  principal: number;
  interest: number;
  balance: number;
}

export interface MortgagePlan {
  rows: PaymentRow[];
  totalPayment: number;
  totalInterest: number;
  firstPayment: number;
  lastPayment: number;
}

export type PrepayStrategy = 'shorten-term' | 'reduce-payment';

export interface PrepayInput {
  base: MortgageInput;
  /** 在第 N 期还款后一次性提前还款 */
  prepayMonth: number;
  /** 提前还款金额（元） */
  prepayAmount: number;
  strategy: PrepayStrategy;
}

export interface PrepayResult {
  plan: MortgagePlan;
  savedInterest: number;
  newMonthlyPayment: number;
  newMonths: number;
  originalRemainingInterest: number;
  newRemainingInterest: number;
}

function validate(principal: number, annualRate: number, months: number): void {
  if (!(principal > 0)) throw new Error('贷款金额必须大于 0');
  if (!(annualRate >= 0)) throw new Error('年利率不能为负');
  if (!Number.isInteger(months) || months <= 0) throw new Error('贷款期数必须为正整数');
}

/** 等额本息的每期固定还款额。 */
function annuityPayment(principal: number, monthlyRate: number, months: number): number {
  if (monthlyRate === 0) return principal / months;
  const factor = Math.pow(1 + monthlyRate, months);
  return (principal * monthlyRate * factor) / (factor - 1);
}

function buildPlan(rows: PaymentRow[]): MortgagePlan {
  let totalPayment = 0;
  let totalInterest = 0;
  for (const row of rows) {
    totalPayment += row.payment;
    totalInterest += row.interest;
  }
  return {
    rows,
    totalPayment,
    totalInterest,
    firstPayment: rows[0]?.payment ?? 0,
    lastPayment: rows[rows.length - 1]?.payment ?? 0,
  };
}

/** 生成完整逐月还款计划。内部保留完整浮点精度，仅在展示层四舍五入。 */
export function calcPlan(input: MortgageInput): MortgagePlan {
  const { principal, annualRate, months, method } = input;
  validate(principal, annualRate, months);
  const monthlyRate = annualRate / 100 / 12;
  const rows: PaymentRow[] = [];
  let balance = principal;

  if (method === 'equal-principal-interest') {
    const payment = annuityPayment(principal, monthlyRate, months);
    for (let month = 1; month <= months; month += 1) {
      const interest = balance * monthlyRate;
      let principalPart = payment - interest;
      let actualPayment = payment;
      if (month === months) {
        // 末期抹平浮点尾差，使剩余本金精确归零。
        principalPart = balance;
        actualPayment = principalPart + interest;
      }
      balance -= principalPart;
      if (month === months) balance = 0;
      rows.push({ month, payment: actualPayment, principal: principalPart, interest, balance });
    }
  } else {
    const principalPart = principal / months;
    for (let month = 1; month <= months; month += 1) {
      const interest = balance * monthlyRate;
      let currentPrincipal = principalPart;
      if (month === months) currentPrincipal = balance;
      const payment = currentPrincipal + interest;
      balance -= currentPrincipal;
      if (month === months) balance = 0;
      rows.push({ month, payment, principal: currentPrincipal, interest, balance });
    }
  }

  return buildPlan(rows);
}

/**
 * 提前还贷测算：在原计划第 N 期还款后一次性还款，比较缩短年限与减少月供两种策略。
 */
export function calcPrepayment(input: PrepayInput): PrepayResult {
  const { base, prepayMonth, prepayAmount, strategy } = input;
  validate(base.principal, base.annualRate, base.months);
  const monthlyRate = base.annualRate / 100 / 12;

  const original = calcPlan(base);
  const month = Math.max(1, Math.min(Math.round(prepayMonth), base.months));

  // 已还期数：1 .. month-1；剩余期数：month .. months
  const paidRows = original.rows.slice(0, month - 1);
  const remainingRows = original.rows.slice(month - 1);
  const originalRemainingInterest = remainingRows.reduce((sum, row) => sum + row.interest, 0);

  const remainingBalance = month === 1 ? base.principal : paidRows[paidRows.length - 1]!.balance;
  const newBalance = Math.max(0, remainingBalance - Math.max(0, prepayAmount));
  const remainingMonths = base.months - (month - 1);

  let newRows: PaymentRow[] = [];
  let newMonthlyPayment = 0;

  if (newBalance > 1e-9) {
    let scheduleMonths: number;
    if (strategy === 'reduce-payment') {
      scheduleMonths = remainingMonths;
    } else {
      // 缩短年限：保持原等额本息月供，解新的剩余期数。
      const payment = annuityPayment(base.principal, monthlyRate, base.months);
      if (monthlyRate === 0) {
        scheduleMonths = Math.ceil(newBalance / payment);
      } else {
        const ratio = (newBalance * monthlyRate) / payment;
        scheduleMonths = ratio >= 1
          ? remainingMonths
          : Math.ceil(-Math.log(1 - ratio) / Math.log(1 + monthlyRate));
      }
      scheduleMonths = Math.max(1, Math.min(scheduleMonths, remainingMonths));
    }

    const subPlan = calcPlan({
      principal: newBalance,
      annualRate: base.annualRate,
      months: scheduleMonths,
      method: 'equal-principal-interest',
    });
    newRows = subPlan.rows.map((row, index) => ({ ...row, month: month + index }));
    newMonthlyPayment = subPlan.firstPayment;
  }

  const plan = buildPlan([...paidRows, ...newRows]);
  const newRemainingInterest = newRows.reduce((sum, row) => sum + row.interest, 0);
  const savedInterest = Math.round((originalRemainingInterest - newRemainingInterest) * 100) / 100;

  return {
    plan,
    savedInterest,
    newMonthlyPayment,
    newMonths: plan.rows.length,
    originalRemainingInterest,
    newRemainingInterest,
  };
}

/** 组合贷：按月对齐，逐项相加；长度不一致时短的一侧补零行。 */
export function calcCombination(commercial: MortgageInput, fund: MortgageInput): MortgagePlan {
  const a = calcPlan(commercial);
  const b = calcPlan(fund);
  const length = Math.max(a.rows.length, b.rows.length);
  const zero = (month: number): PaymentRow => ({ month, payment: 0, principal: 0, interest: 0, balance: 0 });
  const rows: PaymentRow[] = [];

  for (let index = 0; index < length; index += 1) {
    const ra = a.rows[index] ?? zero(index + 1);
    const rb = b.rows[index] ?? zero(index + 1);
    rows.push({
      month: index + 1,
      payment: ra.payment + rb.payment,
      principal: ra.principal + rb.principal,
      interest: ra.interest + rb.interest,
      balance: ra.balance + rb.balance,
    });
  }

  return buildPlan(rows);
}
