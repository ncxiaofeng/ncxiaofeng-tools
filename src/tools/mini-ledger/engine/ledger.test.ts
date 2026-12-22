import { describe, expect, it } from 'vitest';
import {
  addTransaction,
  buildLedgerCsv,
  categoriesFor,
  categoryTotals,
  createEmptyLedgerState,
  csvEscape,
  deleteTransaction,
  sanitizeLedgerState,
  setMonthlyBudget,
  summarizeMonth,
  transactionsForMonth,
  type LedgerState,
  type LedgerTransaction,
} from './ledger';

function makeState(): LedgerState {
  let state = createEmptyLedgerState();
  state = addTransaction(state, { type: 'income', category: '工资', amount: 12000, date: '2025-01-05' });
  state = addTransaction(state, { type: 'expense', category: '餐饮', amount: 32.5, date: '2025-01-06', note: '午餐' });
  state = addTransaction(state, { type: 'expense', category: '交通', amount: 8, date: '2025-01-07' });
  state = addTransaction(state, { type: 'expense', category: '餐饮', amount: 67.5, date: '2025-01-08' });
  state = addTransaction(state, { type: 'expense', category: '购物', amount: 200, date: '2025-02-01' });
  state = addTransaction(state, { type: 'income', category: '奖金', amount: 500, date: '2025-02-02' });
  return state;
}

describe('mini-ledger 纯逻辑', () => {
  it('按月筛选并汇总收入、支出、结余', () => {
    const state = makeState();
    const january = summarizeMonth(state, '2025-01');
    expect(january.income).toBe(12000);
    expect(january.expense).toBe(108);
    expect(january.balance).toBe(11892);
    expect(january.count).toBe(4);
    expect(summarizeMonth(state, '2025-02').expense).toBe(200);
    expect(transactionsForMonth(state, '2025-01')).toHaveLength(4);
    expect(transactionsForMonth(state, '2025-02').map((item) => item.date)).toEqual([
      '2025-02-02',
      '2025-02-01',
    ]);
    // 跨月记录不会混入当前月
    expect(transactionsForMonth(state, '2025-01').every((item) => item.date.startsWith('2025-01'))).toBe(true);
  });

  it('分类汇总按金额降序并计算占比', () => {
    const state = makeState();
    const ranking = categoryTotals(state, '2025-01', 'expense');
    expect(ranking.map((item) => item.category)).toEqual(['餐饮', '交通']);
    expect(ranking[0]!.amount).toBe(100);
    expect(ranking[0]!.count).toBe(2);
    expect(ranking[0]!.share).toBeCloseTo(100 / 108, 10);
    expect(ranking[1]!.share).toBeCloseTo(8 / 108, 10);
    const income = categoryTotals(state, '2025-01', 'income');
    expect(income).toHaveLength(1);
    expect(income[0]!.share).toBe(1);
  });

  it('预算进度与结余：未设置预算时为 0，超支允许比例 > 1', () => {
    let state = makeState();
    expect(summarizeMonth(state, '2025-01').budgetRatio).toBe(0);
    expect(summarizeMonth(state, '2025-01').budgetRemaining).toBe(0);
    state = setMonthlyBudget(state, '2025-01', 1000);
    const summary = summarizeMonth(state, '2025-01');
    expect(summary.budget).toBe(1000);
    expect(summary.budgetRemaining).toBe(892);
    expect(summary.budgetRatio).toBeCloseTo(0.108, 10);
    state = setMonthlyBudget(state, '2025-01', 50);
    expect(summarizeMonth(state, '2025-01').budgetRatio).toBeCloseTo(2.16, 10);
    expect(summarizeMonth(state, '2025-01').budgetRemaining).toBe(-58);
    // 预算为 0 表示取消预算
    state = setMonthlyBudget(state, '2025-01', 0);
    expect(state.budgets['2025-01']).toBeUndefined();
  });

  it('新增、删除与金额归一化', () => {
    let state = createEmptyLedgerState();
    state = addTransaction(state, { type: 'expense', category: '餐饮', amount: 10.005, date: '2025-03-01' });
    expect(state.transactions[0]!.amount).toBe(10.01);
    const id = state.transactions[0]!.id;
    expect(deleteTransaction(state, id).transactions).toHaveLength(0);
    expect(deleteTransaction(state, 'missing').transactions).toHaveLength(1);
    // 非法金额 / 日期不产生记录
    expect(addTransaction(state, { type: 'expense', category: '餐饮', amount: 0, date: '2025-03-01' }).transactions).toHaveLength(1);
    expect(addTransaction(state, { type: 'expense', category: '餐饮', amount: 5, date: '2025-02-30' }).transactions).toHaveLength(1);
  });

  it('坏数据安全收敛：坏字段丢弃、非法预算忽略、JSON 形状错误回落空状态', () => {
    expect(sanitizeLedgerState(null)).toEqual(createEmptyLedgerState());
    expect(sanitizeLedgerState('oops')).toEqual(createEmptyLedgerState());
    const state = sanitizeLedgerState({
      version: 9,
      transactions: [
        { id: 'a', type: 'income', category: '工资', amount: '123.456', date: '2025-01-02', note: 'x'.repeat(200) },
        { id: 'a', type: 'expense', category: '', amount: 5, date: '2025-01-03' },
        { id: 'bad', type: 'expense', category: '餐饮', amount: -1, date: '2025-01-03' },
        { id: 'bad2', type: 'expense', category: '餐饮', amount: 10, date: 'not-a-date' },
        'garbage',
      ],
      budgets: { '2025-01': '800', '2025-13': 100, '2025-02': -5, bad: 1 },
    });
    expect(state.version).toBe(1);
    expect(state.transactions).toHaveLength(2);
    expect(state.transactions[0]!.amount).toBe(123.46);
    expect(state.transactions[0]!.note).toHaveLength(120);
    expect(state.transactions[1]!.category).toBe('其他支出');
    expect(new Set(state.transactions.map((item) => item.id)).size).toBe(2);
    expect(state.budgets).toEqual({ '2025-01': 800 });
  });

  it('CSV 转义遵循 RFC 4180：逗号、双引号、CRLF 均被正确包裹', () => {
    expect(csvEscape('普通文本')).toBe('普通文本');
    expect(csvEscape('a,b')).toBe('"a,b"');
    expect(csvEscape('他说"你好"')).toBe('"他说""你好"""');
    expect(csvEscape('第一行\n第二行')).toBe('"第一行\n第二行"');
    expect(csvEscape('a\r\nb')).toBe('"a\r\nb"');
  });

  it('CSV 导出带 UTF-8 BOM、CRLF 与完整转义', () => {
    const transactions: LedgerTransaction[] = [
      { id: 't2', type: 'expense', category: '餐饮', amount: 50, date: '2025-01-02', note: '他说"好吃", 下次再来' },
      { id: 't1', type: 'income', category: '工资', amount: 1000, date: '2025-01-01', note: '一月\n工资' },
    ];
    const csv = buildLedgerCsv(transactions);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('日期,类型,分类,金额,备注');
    expect(csv).toContain('\r\n');
    expect(csv).toContain('2025-01-01,收入,工资,1000.00,"一月\n工资"');
    expect(csv).toContain('2025-01-02,支出,餐饮,50.00,"他说""好吃"", 下次再来"');
    // 排序后收入行在前
    expect(csv.indexOf('2025-01-01')).toBeLessThan(csv.indexOf('2025-01-02'));
  });

  it('分类列表随收支类型切换', () => {
    expect(categoriesFor('income')).toContain('工资');
    expect(categoriesFor('expense')).toContain('餐饮');
    expect(categoriesFor('income')).not.toContain('餐饮');
  });
});
