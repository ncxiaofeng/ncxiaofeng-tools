import { isValidDateKey, todayKey } from '../../../shared/utils/dateKey';
import { createId } from '../../../shared/utils/id';

/** 极简轻记账纯逻辑：收支记录、按月汇总、分类排行与 RFC 4180 CSV 导出。 */

export type TransactionType = 'income' | 'expense';

export interface LedgerTransaction {
  id: string;
  type: TransactionType;
  category: string;
  /** 正数金额，两位小数 */
  amount: number;
  /** YYYY-MM-DD */
  date: string;
  note: string;
}

export interface LedgerState {
  version: 1;
  transactions: LedgerTransaction[];
  /** YYYY-MM → 当月预算（元） */
  budgets: Record<string, number>;
}

export const MINI_LEDGER_STORAGE_KEY = 'fengtools:mini-ledger';
export const MAX_TRANSACTIONS = 5000;
export const MAX_AMOUNT = 1_000_000_000_000;
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const INCOME_CATEGORIES: readonly string[] = [
  '工资',
  '奖金',
  '兼职',
  '投资收益',
  '礼金',
  '其他收入',
] as const;

export const EXPENSE_CATEGORIES: readonly string[] = [
  '餐饮',
  '交通',
  '购物',
  '居住',
  '娱乐',
  '医疗',
  '教育',
  '通讯',
  '人情',
  '其他支出',
] as const;

export const TRANSACTION_TYPE_LABELS: Readonly<Record<TransactionType, string>> = {
  income: '收入',
  expense: '支出',
};

export function categoriesFor(type: TransactionType): readonly string[] {
  return type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
}

export function createEmptyLedgerState(): LedgerState {
  return { version: 1, transactions: [], budgets: {} };
}

/** 金额统一保留两位小数（四舍五入，规避 10.005 这类浮点误差）。 */
export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/** 金额统一保留两位小数；非有限值返回 null。 */
export function normalizeAmount(value: unknown): number | null {
  const amount = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) return null;
  return roundMoney(amount);
}

/** 把任意 localStorage 数据收敛为合法状态：坏字段丢弃，绝不抛错。 */
export function sanitizeLedgerState(raw: unknown): LedgerState {
  if (!raw || typeof raw !== 'object') return createEmptyLedgerState();
  const source = raw as Record<string, unknown>;
  const rawTransactions = Array.isArray(source.transactions) ? source.transactions : [];
  const transactions: LedgerTransaction[] = [];
  const ids = new Set<string>();

  for (const entry of rawTransactions) {
    if (!entry || typeof entry !== 'object') continue;
    if (transactions.length >= MAX_TRANSACTIONS) break;
    const item = entry as Record<string, unknown>;
    const type: TransactionType = item.type === 'income' ? 'income' : 'expense';
    const amount = normalizeAmount(item.amount);
    if (amount === null) continue;
    if (!isValidDateKey(item.date)) continue;
    let id = typeof item.id === 'string' && item.id ? item.id.slice(0, 64) : createId('tx');
    if (ids.has(id)) id = createId('tx');
    ids.add(id);
    const category =
      typeof item.category === 'string' && item.category.trim()
        ? item.category.trim().slice(0, 20)
        : type === 'income'
          ? '其他收入'
          : '其他支出';
    const note = typeof item.note === 'string' ? item.note.trim().slice(0, 120) : '';
    transactions.push({ id, type, category, amount, date: item.date, note });
  }

  const budgets: Record<string, number> = {};
  if (source.budgets && typeof source.budgets === 'object' && !Array.isArray(source.budgets)) {
    for (const [month, value] of Object.entries(source.budgets as Record<string, unknown>)) {
      if (!MONTH_PATTERN.test(month)) continue;
      const numeric = typeof value === 'number' ? value : Number(value);
      if (!Number.isFinite(numeric) || numeric < 0 || numeric > MAX_AMOUNT) continue;
      budgets[month] = roundMoney(numeric);
    }
  }

  return { version: 1, transactions, budgets };
}

export interface TransactionDraft {
  type: TransactionType;
  category: string;
  amount: number;
  date: string;
  note?: string;
}

/** 新增一笔记录；金额 / 日期非法时返回原状态（调用方负责校验并提示）。 */
export function addTransaction(state: LedgerState, draft: TransactionDraft): LedgerState {
  const amount = normalizeAmount(draft.amount);
  if (amount === null || !isValidDateKey(draft.date)) return state;
  if (state.transactions.length >= MAX_TRANSACTIONS) return state;
  const type: TransactionType = draft.type === 'income' ? 'income' : 'expense';
  const category = draft.category.trim().slice(0, 20) || categoriesFor(type)[0]!;
  const transaction: LedgerTransaction = {
    id: createId('tx'),
    type,
    category,
    amount,
    date: draft.date,
    note: (draft.note ?? '').trim().slice(0, 120),
  };
  return { ...state, transactions: [...state.transactions, transaction] };
}

export function deleteTransaction(state: LedgerState, id: string): LedgerState {
  if (!state.transactions.some((item) => item.id === id)) return state;
  return { ...state, transactions: state.transactions.filter((item) => item.id !== id) };
}

/** 设置某月预算（0 表示取消预算）。 */
export function setMonthlyBudget(state: LedgerState, month: string, amount: number): LedgerState {
  if (!MONTH_PATTERN.test(month) || !Number.isFinite(amount) || amount < 0 || amount > MAX_AMOUNT) {
    return state;
  }
  const budgets = { ...state.budgets };
  const rounded = roundMoney(amount);
  if (rounded === 0) delete budgets[month];
  else budgets[month] = rounded;
  return { ...state, budgets };
}

export function monthKeyOf(date: string): string {
  return date.slice(0, 7);
}

/** 当前月份（本地时区 YYYY-MM）。 */
export function currentMonthKey(now: Date = new Date()): string {
  return todayKey(now).slice(0, 7);
}

/** 按月筛选（传入 all 返回全部），按日期倒序、同日按 id 保证稳定。 */
export function transactionsForMonth(
  state: LedgerState,
  month: string,
): LedgerTransaction[] {
  const list =
    month === 'all'
      ? [...state.transactions]
      : state.transactions.filter((item) => monthKeyOf(item.date) === month);
  return list.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

/** 有记录或设置过预算的月份，倒序排列。 */
export function availableMonths(state: LedgerState): string[] {
  const months = new Set<string>(Object.keys(state.budgets));
  for (const item of state.transactions) months.add(monthKeyOf(item.date));
  return [...months].sort((a, b) => b.localeCompare(a));
}

export interface MonthSummary {
  month: string;
  income: number;
  expense: number;
  balance: number;
  budget: number;
  budgetRemaining: number;
  /** 支出 / 预算；未设置预算时为 0，允许 > 1 表示超支 */
  budgetRatio: number;
  count: number;
}

/** 月度汇总：收入、支出、结余与预算进度。 */
export function summarizeMonth(state: LedgerState, month: string): MonthSummary {
  let income = 0;
  let expense = 0;
  let count = 0;
  for (const item of state.transactions) {
    if (monthKeyOf(item.date) !== month) continue;
    count += 1;
    if (item.type === 'income') income += item.amount;
    else expense += item.amount;
  }
  income = roundMoney(income);
  expense = roundMoney(expense);
  const budget = state.budgets[month] ?? 0;
  return {
    month,
    income,
    expense,
    balance: roundMoney(income - expense),
    budget,
    budgetRemaining: budget > 0 ? roundMoney(budget - expense) : 0,
    budgetRatio: budget > 0 ? expense / budget : 0,
    count,
  };
}

export interface CategoryTotal {
  category: string;
  amount: number;
  count: number;
  /** 占同类型总额的比例（0–1） */
  share: number;
}

/** 指定月份、指定类型的分类汇总排行（金额降序）。 */
export function categoryTotals(
  state: LedgerState,
  month: string,
  type: TransactionType = 'expense',
): CategoryTotal[] {
  const totals = new Map<string, { amount: number; count: number }>();
  let grandTotal = 0;
  for (const item of state.transactions) {
    if (item.type !== type) continue;
    if (month !== 'all' && monthKeyOf(item.date) !== month) continue;
    const entry = totals.get(item.category) ?? { amount: 0, count: 0 };
    entry.amount += item.amount;
    entry.count += 1;
    totals.set(item.category, entry);
    grandTotal += item.amount;
  }
  return [...totals.entries()]
    .map(([category, entry]) => ({
      category,
      amount: roundMoney(entry.amount),
      count: entry.count,
      share: grandTotal > 0 ? entry.amount / grandTotal : 0,
    }))
    .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
}

/** RFC 4180 字段转义：含逗号、双引号或换行时整体加引号，内部引号翻倍。 */
export function csvEscape(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * 导出 CSV 文本（含 UTF-8 BOM、CRLF 行结束符，Excel 直接打开不乱码）。
 * 列：日期、类型、分类、金额、备注。
 */
export function buildLedgerCsv(transactions: readonly LedgerTransaction[]): string {
  const header = ['日期', '类型', '分类', '金额', '备注'];
  const rows = [...transactions]
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((item) => [
      item.date,
      TRANSACTION_TYPE_LABELS[item.type],
      item.category,
      item.amount.toFixed(2),
      item.note,
    ]);
  const body = [header, ...rows].map((row) => row.map(csvEscape).join(',')).join('\r\n');
  return `\uFEFF${body}\r\n`;
}
