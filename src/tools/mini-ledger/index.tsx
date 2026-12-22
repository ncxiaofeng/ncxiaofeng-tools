import {
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState } from '../../shared/components/EmptyState';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { usePersistentState } from '../../shared/hooks/usePersistentState';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { isValidDateKey, todayKey } from '../../shared/utils/dateKey';
import {
  EXPENSE_CATEGORIES,
  MAX_AMOUNT,
  MINI_LEDGER_STORAGE_KEY,
  addTransaction,
  buildLedgerCsv,
  categoriesFor,
  categoryTotals,
  createEmptyLedgerState,
  currentMonthKey,
  deleteTransaction,
  monthKeyOf,
  sanitizeLedgerState,
  setMonthlyBudget,
  summarizeMonth,
  transactionsForMonth,
  type LedgerState,
  type TransactionType,
} from './engine/ledger';

const TYPE_OPTIONS: readonly { value: TransactionType; label: string }[] = [
  { value: 'expense', label: '支出' },
  { value: 'income', label: '收入' },
];

const RANKING_OPTIONS: readonly { value: TransactionType; label: string }[] = [
  { value: 'expense', label: '支出排行' },
  { value: 'income', label: '收入排行' },
];

function formatMoney(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatSigned(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}${formatMoney(Math.abs(value))}`;
}

function monthLabel(month: string): string {
  const [year, mon] = month.split('-');
  return `${year} 年 ${Number(mon)} 月`;
}

function shiftMonth(month: string, delta: number): string {
  const [year, mon] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year!, mon! - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export default function MiniLedger() {
  const [state, setState] = usePersistentState<LedgerState>(
    MINI_LEDGER_STORAGE_KEY,
    createEmptyLedgerState(),
    sanitizeLedgerState,
  );
  const [month, setMonth] = useState(() => currentMonthKey());
  const [txType, setTxType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]!);
  const [date, setDate] = useState(() => todayKey());
  const [note, setNote] = useState('');
  const [formError, setFormError] = useState('');
  const [rankingType, setRankingType] = useState<TransactionType>('expense');

  const summary = useMemo(() => summarizeMonth(state, month), [state, month]);
  const monthTransactions = useMemo(() => transactionsForMonth(state, month), [state, month]);
  const ranking = useMemo(() => categoryTotals(state, month, rankingType), [state, month, rankingType]);
  const budgetRatio = summary.budget > 0 ? summary.budgetRatio : 0;
  const overBudget = summary.budget > 0 && summary.expense > summary.budget;

  const changeType = (next: TransactionType) => {
    setTxType(next);
    setCategory(categoriesFor(next)[0]!);
    setFormError('');
  };

  const submitTransaction = () => {
    const numeric = Number(amount);
    if (!amount.trim() || !Number.isFinite(numeric) || numeric <= 0) {
      setFormError('请输入大于 0 的金额');
      return;
    }
    if (numeric > MAX_AMOUNT) {
      setFormError('金额超出可记录范围');
      return;
    }
    if (!isValidDateKey(date)) {
      setFormError('请选择有效的日期');
      return;
    }
    setState((current) =>
      addTransaction(current, { type: txType, category, amount: numeric, date, note }),
    );
    setAmount('');
    setNote('');
    setFormError('');
    setMonth(monthKeyOf(date));
  };

  const handleExport = () => {
    if (monthTransactions.length === 0) return;
    const csv = buildLedgerCsv(monthTransactions);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `小枫记账-${month}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const exportButton = (
    <Button
      size="sm"
      icon={<Download size={14} strokeWidth={1.8} />}
      onClick={handleExport}
      disabled={monthTransactions.length === 0}
    >
      导出本月 CSV
    </Button>
  );

  return (
    <ToolLayout
      toolId="mini-ledger"
      title="极简轻记账"
      description="收入 / 支出分类记账、按月筛选、预算进度与分类排行，一键导出带 UTF-8 BOM 的 CSV，Excel 打开不乱码"
      runtime="local"
      category="daily"
      icon="Wallet"
      headerActions={exportButton}
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="记一笔" hint={`${state.transactions.length} 笔记录`}>
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              submitTransaction();
            }}
          >
            <FluidSegmented
              layoutId="mini-ledger-type"
              ariaLabel="收支类型"
              options={TYPE_OPTIONS}
              value={txType}
              onChange={changeType}
              compact
            />
            <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
              金额（元）
              <input
                inputMode="decimal"
                type="number"
                min="0"
                step="0.01"
                value={amount}
                onChange={(event) => setAmount(event.target.value)}
                placeholder="0.00"
                aria-label="金额（元）"
                className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-right font-mono text-[15px] tabular-nums text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
                分类
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  aria-label="分类"
                  className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2 text-[13px] text-ink outline-none transition-natural focus:border-accent"
                >
                  {categoriesFor(txType).map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
                日期
                <input
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  aria-label="日期"
                  className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2 font-mono text-[12px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
                />
              </label>
            </div>
            <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
              备注（可选）
              <input
                value={note}
                maxLength={120}
                onChange={(event) => setNote(event.target.value)}
                placeholder="例如：和朋友吃午饭"
                aria-label="备注（可选）"
                className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-[13px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
              />
            </label>
            {formError && (
              <p role="alert" className="text-[11px] leading-relaxed text-accent">
                {formError}
              </p>
            )}
            <Button type="submit" variant="primary" icon={<Plus size={15} strokeWidth={2} />}>
              记下这笔{txType === 'expense' ? '支出' : '收入'}
            </Button>
            <p className="text-[10px] leading-relaxed text-ink-faint">
              所有账目只保存在当前浏览器本地，不会上传到任何服务器。
            </p>
          </form>
        </PanelSection>

        <PanelSection title="月度预算" hint={summary.budget > 0 ? `${formatMoney(summary.budget)} 元` : '未设置'}>
          <form
            key={month}
            className="flex items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const formData = new FormData(event.currentTarget);
              const raw = String(formData.get('budget') ?? '').trim();
              const value = raw === '' ? 0 : Number(raw);
              if (!Number.isFinite(value) || value < 0) return;
              setState((current) => setMonthlyBudget(current, month, value));
            }}
          >
            <label className="flex flex-1 flex-col gap-1 text-[11px] text-ink-faint">
              {monthLabel(month)} 预算（元）
              <input
                name="budget"
                type="number"
                min="0"
                step="0.01"
                defaultValue={summary.budget > 0 ? summary.budget : ''}
                placeholder="例如 3000"
                aria-label="月度预算（元）"
                className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-right font-mono text-[13px] tabular-nums text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
              />
            </label>
            <Button type="submit" size="sm">
              保存预算
            </Button>
          </form>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            预算按月份单独保存，填 0 可取消当月预算。
          </p>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <section className="surface-card rounded-[var(--radius-card)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="上一个月"
                onClick={() => setMonth((current) => shiftMonth(current, -1))}
                className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
              >
                <ChevronLeft size={15} strokeWidth={1.8} />
              </button>
              <input
                type="month"
                value={month}
                aria-label="选择月份"
                onChange={(event) => {
                  if (/^\d{4}-\d{2}$/.test(event.target.value)) setMonth(event.target.value);
                }}
                className="h-8 rounded-[var(--radius-control)] border border-line bg-elevated px-2 font-mono text-[12px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
              />
              <button
                type="button"
                aria-label="下一个月"
                onClick={() => setMonth((current) => shiftMonth(current, 1))}
                className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
              >
                <ChevronRight size={15} strokeWidth={1.8} />
              </button>
              <button
                type="button"
                onClick={() => setMonth(currentMonthKey())}
                className="rounded-[var(--radius-pill)] border border-line px-2 py-1 text-[10px] text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
              >
                回到本月
              </button>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">
              {monthLabel(month)} · {summary.count} 笔
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 p-2.5">
              <p className="text-[10px] text-ink-faint">本月收入</p>
              <p className="mt-0.5 font-mono text-[16px] font-semibold tabular-nums text-ink">
                {formatMoney(summary.income)}
              </p>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 p-2.5">
              <p className="text-[10px] text-ink-faint">本月支出</p>
              <p className="mt-0.5 font-mono text-[16px] font-semibold tabular-nums text-ink">
                {formatMoney(summary.expense)}
              </p>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 p-2.5">
              <p className="text-[10px] text-ink-faint">本月结余</p>
              <p
                className={`mt-0.5 font-mono text-[16px] font-semibold tabular-nums ${
                  summary.balance < 0 ? 'text-accent' : 'text-ink'
                }`}
              >
                {formatSigned(summary.balance)}
              </p>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 p-2.5">
              <p className="text-[10px] text-ink-faint">预算剩余</p>
              <p
                className={`mt-0.5 font-mono text-[16px] font-semibold tabular-nums ${
                  overBudget ? 'text-accent' : 'text-ink'
                }`}
              >
                {summary.budget > 0 ? formatMoney(summary.budgetRemaining) : '—'}
              </p>
            </div>
          </div>

          {summary.budget > 0 ? (
            <div className="mt-4">
              <div className="flex items-center justify-between text-[11px] text-ink-soft">
                <span>
                  预算进度 {formatMoney(summary.expense)} / {formatMoney(summary.budget)}
                </span>
                <span className={`font-mono tabular-nums ${overBudget ? 'text-accent' : 'text-ink-faint'}`}>
                  {Math.round(budgetRatio * 100)}%{overBudget ? ' · 已超支' : ''}
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="月度预算使用进度"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, Math.round(budgetRatio * 100))}
                className="mt-1.5 h-2 overflow-hidden rounded-[var(--radius-pill)] bg-elevated"
              >
                <div
                  className={`h-full rounded-[var(--radius-pill)] transition-natural ${
                    overBudget ? 'bg-accent' : 'bg-ink-soft'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(0, budgetRatio * 100))}%` }}
                />
              </div>
            </div>
          ) : (
            <p className="mt-4 text-[11px] leading-relaxed text-ink-faint">
              还没有设置 {monthLabel(month)} 的预算，可在左侧填写后查看剩余进度条。
            </p>
          )}
        </section>

        <PanelSection title="分类汇总排行" hint={`${ranking.length} 个分类`}>
          <FluidSegmented
            layoutId="mini-ledger-ranking"
            ariaLabel="排行类型"
            options={RANKING_OPTIONS}
            value={rankingType}
            onChange={setRankingType}
            compact
          />
          {ranking.length === 0 ? (
            <p className="py-2 text-[11px] leading-relaxed text-ink-faint">
              本月还没有{rankingType === 'expense' ? '支出' : '收入'}分类数据。
            </p>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {ranking.map((item) => (
                <li key={item.category}>
                  <div className="flex items-baseline justify-between gap-2 text-[12px] text-ink">
                    <span>
                      {item.category}
                      <span className="ml-1.5 text-[10px] text-ink-faint">{item.count} 笔</span>
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatMoney(item.amount)}
                      <span className="ml-1.5 text-[10px] text-ink-faint">
                        {Math.round(item.share * 100)}%
                      </span>
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-[var(--radius-pill)] bg-elevated">
                    <div
                      className="h-full rounded-[var(--radius-pill)] bg-accent transition-natural"
                      style={{ width: `${Math.max(2, item.share * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </PanelSection>

        <PanelSection title="收支明细" hint={`${monthTransactions.length} 笔`}>
          {monthTransactions.length === 0 ? (
            <EmptyState
              compact
              icon={<Wallet size={22} strokeWidth={1.6} />}
              title={`${monthLabel(month)}还没有记录`}
              description="在左侧记下第一笔收支；也可以切换月份查看历史账目。CSV 导出只包含当前筛选月份。"
            />
          ) : (
            <ul className="flex flex-col gap-1.5">
              {monthTransactions.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-2.5 rounded-[var(--radius-control)] border border-line bg-elevated/50 px-2.5 py-2"
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      item.type === 'income'
                        ? 'bg-accent-soft text-accent'
                        : 'bg-surface text-ink-soft'
                    }`}
                    aria-hidden="true"
                  >
                    {item.type === 'income' ? (
                      <TrendingUp size={15} strokeWidth={1.8} />
                    ) : (
                      <TrendingDown size={15} strokeWidth={1.8} />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 text-[12px] text-ink">
                      <span className="font-medium">{item.category}</span>
                      <span className="text-[10px] text-ink-faint">
                        {item.type === 'income' ? '收入' : '支出'}
                      </span>
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-ink-faint">
                      <span className="font-mono tabular-nums">{item.date}</span>
                      {item.note && <span> · {item.note}</span>}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[13px] font-medium tabular-nums ${
                      item.type === 'income' ? 'text-ink' : 'text-ink-soft'
                    }`}
                  >
                    {item.type === 'income' ? '+' : '−'}
                    {formatMoney(item.amount)}
                  </span>
                  <button
                    type="button"
                    aria-label={`删除 ${item.date} ${item.category} ${formatMoney(item.amount)} 元记录`}
                    onClick={() => setState((current) => deleteTransaction(current, item.id))}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-faint transition-natural hover:bg-surface hover:text-accent"
                  >
                    <Trash2 size={14} strokeWidth={1.8} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-[11px] leading-relaxed text-ink-faint">
            CSV 列：日期 / 类型 / 分类 / 金额 / 备注；字段内逗号、双引号与换行均按 RFC 4180 自动转义，文件以 UTF-8
            BOM 开头。
          </p>
        </PanelSection>
      </div>
    </ToolLayout>
  );
}
