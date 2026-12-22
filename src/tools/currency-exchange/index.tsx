import { ArrowLeftRight, Coins, Loader2, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented, type FluidSegmentedOption } from '../../shared/ui/FluidSegmented';
import {
  CURRENCIES,
  buildRateTable,
  crossRate,
  fetchRates,
  formatAmount,
  formatRate,
  formatUpdatedAt,
  getCurrencyInfo,
  type RatesData,
} from './engine/rates';

type Mode = 'convert' | 'table';

const MODE_OPTIONS: readonly FluidSegmentedOption<Mode>[] = [
  { value: 'convert', label: '双向换算' },
  { value: 'table', label: '基准对照表' },
];

const QUICK_AMOUNTS = [100, 1000, 5000, 10000] as const;

function parseAmount(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

function toEditableAmount(amount: number, code: string): string {
  const digits = getCurrencyInfo(code)?.digits ?? 2;
  return amount.toFixed(digits);
}

export default function CurrencyExchange() {
  const [fromCode, setFromCode] = useState('CNY');
  const [toCode, setToCode] = useState('USD');
  const [fromAmount, setFromAmount] = useState('100');
  const [toAmount, setToAmount] = useState('');
  const [ratesData, setRatesData] = useState<RatesData | null>(null);
  const [origin, setOrigin] = useState<'edge' | 'direct' | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<Mode>('convert');
  const alive = useRef(true);
  const requestId = useRef(0);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const loadRates = useCallback(async () => {
    const seq = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      const result = await fetchRates('CNY');
      if (!alive.current || seq !== requestId.current) return;
      setRatesData(result.data);
      setOrigin(result.origin);
    } catch (cause) {
      if (!alive.current || seq !== requestId.current) return;
      setError(cause instanceof Error ? cause.message : '汇率数据加载失败，请稍后重试');
    } finally {
      if (alive.current && seq === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRates();
  }, [loadRates]);

  const rates = ratesData?.rates ?? null;
  const rate = useMemo(
    () => (rates ? crossRate(fromCode, toCode, rates) : null),
    [rates, fromCode, toCode],
  );

  // 汇率或币种变化时，以源金额为准刷新目标金额。
  useEffect(() => {
    if (!rates) return;
    const amount = parseAmount(fromAmount);
    if (amount === null || rate === null) {
      setToAmount('');
      return;
    }
    setToAmount(toEditableAmount(amount * rate, toCode));
    // 仅由汇率 / 币种变化驱动；源金额输入由 handleFromAmountChange 处理。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rates, fromCode, toCode, rate]);

  const handleFromAmountChange = (value: string) => {
    setFromAmount(value);
    const amount = parseAmount(value);
    if (!rates || rate === null || amount === null) {
      setToAmount('');
      return;
    }
    setToAmount(toEditableAmount(amount * rate, toCode));
  };

  const handleToAmountChange = (value: string) => {
    setToAmount(value);
    const amount = parseAmount(value);
    if (!rates) return;
    const reverse = crossRate(toCode, fromCode, rates);
    if (reverse === null || amount === null) {
      setFromAmount('');
      return;
    }
    setFromAmount(toEditableAmount(amount * reverse, fromCode));
  };

  const swapCurrencies = () => {
    setFromCode(toCode);
    setToCode(fromCode);
    setFromAmount(toAmount || '0');
    setToAmount(fromAmount);
  };

  const amountNumber = parseAmount(fromAmount);
  const tableRows = useMemo(
    () => (rates ? buildRateTable(amountNumber ?? 0, fromCode, rates) : []),
    [rates, amountNumber, fromCode],
  );

  return (
    <ToolLayout
      toolId="currency-exchange"
      title="实时汇率换算"
      description="13 个主流币种双向即时换算、多币种基准对照表与汇率更新时间展示，优先边缘接口并支持公开汇率源回退"
      runtime="edge"
      category="calc"
      icon="Coins"
      privacyNote="汇率查询仅发送币种代码至公开汇率接口，不会上传任何金额、账号或个人身份信息。"
      headerActions={
        <Button
          size="sm"
          variant="secondary"
          icon={<RefreshCw size={14} strokeWidth={1.8} className={loading ? 'animate-spin' : ''} />}
          onClick={() => void loadRates()}
          disabled={loading}
        >
          刷新
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="换算设置" hint="13 种主流币种">
          <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
            源货币
            <select
              value={fromCode}
              aria-label="源货币"
              onChange={(event) => setFromCode(event.target.value)}
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2 text-[13px] text-ink outline-none transition-natural focus:border-accent"
            >
              {CURRENCIES.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code} · {currency.name}
                </option>
              ))}
            </select>
          </label>
          <div className="flex justify-center">
            <button
              type="button"
              onClick={swapCurrencies}
              aria-label="交换源货币与目标货币"
              className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-pill)] border border-line bg-surface px-3 text-[12px] text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
            >
              <ArrowLeftRight size={13} strokeWidth={1.8} />
              互换
            </button>
          </div>
          <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
            目标货币
            <select
              value={toCode}
              aria-label="目标货币"
              onChange={(event) => setToCode(event.target.value)}
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2 text-[13px] text-ink outline-none transition-natural focus:border-accent"
            >
              {CURRENCIES.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code} · {currency.name}
                </option>
              ))}
            </select>
          </label>
          <div>
            <p className="mb-1.5 text-[11px] text-ink-faint">常用金额</p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_AMOUNTS.map((quick) => (
                <button
                  key={quick}
                  type="button"
                  aria-pressed={fromAmount === String(quick)}
                  onClick={() => handleFromAmountChange(String(quick))}
                  className={`rounded-[var(--radius-pill)] border px-2.5 py-1 font-mono text-[11px] tabular-nums transition-natural ${
                    fromAmount === String(quick)
                      ? 'border-accent/40 bg-accent/10 text-accent'
                      : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {quick.toLocaleString('zh-CN')}
                </button>
              ))}
            </div>
          </div>
        </PanelSection>

        <PanelSection title="数据状态" hint={origin === 'direct' ? '直连兜底' : '边缘接口'}>
          {loading ? (
            <p className="flex items-center gap-2 text-[12px] text-ink-faint">
              <Loader2 size={14} className="animate-spin" strokeWidth={1.8} />
              正在获取实时汇率…
            </p>
          ) : ratesData ? (
            <ul className="flex flex-col gap-1.5 text-[11px] leading-relaxed text-ink-faint">
              <li>
                基准：<span className="font-mono text-ink-soft">1 {ratesData.base}</span>
              </li>
              <li>
                数据源：<span className="text-ink-soft">{ratesData.source}</span>
              </li>
              <li>
                更新时间：
                <span className="font-mono tabular-nums text-ink-soft">
                  {formatUpdatedAt(ratesData.updatedAt)}
                </span>
              </li>
            </ul>
          ) : (
            <p className="text-[12px] text-ink-faint">汇率尚未加载。</p>
          )}
          {error && (
            <p role="alert" className="text-[12px] leading-relaxed text-accent">
              {error}
            </p>
          )}
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <FluidSegmented
          options={MODE_OPTIONS}
          value={mode}
          onChange={setMode}
          layoutId="currency-mode"
          ariaLabel="汇率显示模式"
          compact
        />

        {!ratesData && loading && (
          <div className="surface-card flex min-h-48 flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] p-8 text-ink-faint">
            <Loader2 size={22} className="animate-spin" strokeWidth={1.7} />
            <p className="text-[12px]">正在获取最新汇率…</p>
          </div>
        )}

        {!ratesData && !loading && error && (
          <div role="alert" className="surface-card rounded-[var(--radius-card)] p-5">
            <p className="text-[13px] font-medium text-accent">汇率加载失败</p>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">{error}</p>
            <Button size="sm" className="mt-3" onClick={() => void loadRates()}>
              重试
            </Button>
          </div>
        )}

        {ratesData &&
          (mode === 'convert' ? (
            <section className="surface-card rounded-[var(--radius-card)] p-5">
              <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
                  {fromCode} 金额
                  <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-3 focus-within:border-accent">
                    <span className="text-[13px] text-ink-faint">
                      {getCurrencyInfo(fromCode)?.symbol}
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      value={fromAmount}
                      aria-label={`${fromCode} 金额`}
                      onChange={(event) => handleFromAmountChange(event.target.value)}
                      className="h-11 min-w-0 flex-1 bg-transparent font-mono text-[22px] font-semibold tabular-nums text-ink outline-none"
                    />
                    <span className="font-mono text-[11px] text-ink-faint">{fromCode}</span>
                  </div>
                </label>

                <button
                  type="button"
                  onClick={swapCurrencies}
                  aria-label="交换金额方向"
                  className="mx-auto flex h-9 w-9 items-center justify-center rounded-[var(--radius-pill)] border border-line bg-surface text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
                >
                  <ArrowLeftRight size={15} strokeWidth={1.8} />
                </button>

                <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
                  {toCode} 金额
                  <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-accent/30 bg-elevated px-3 focus-within:border-accent">
                    <span className="text-[13px] text-ink-faint">
                      {getCurrencyInfo(toCode)?.symbol}
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      value={toAmount}
                      aria-label={`${toCode} 金额`}
                      onChange={(event) => handleToAmountChange(event.target.value)}
                      className="h-11 min-w-0 flex-1 bg-transparent font-mono text-[22px] font-semibold tabular-nums text-ink outline-none"
                    />
                    <span className="font-mono text-[11px] text-ink-faint">{toCode}</span>
                  </div>
                </label>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-elevated/60 px-3 py-2.5">
                <p className="font-mono text-[12px] tabular-nums text-ink-soft">
                  1 {fromCode} = {formatRate(rate)} {toCode}
                </p>
                <p className="text-[11px] text-ink-faint">
                  {amountNumber !== null && rate !== null
                    ? `${formatAmount(amountNumber, fromCode)} ${fromCode} ≈ ${formatAmount(amountNumber * rate, toCode)} ${toCode}`
                    : '请输入有效金额'}
                </p>
              </div>

              <p className="mt-3 flex items-center gap-1.5 text-[11px] leading-relaxed text-ink-faint">
                <Coins size={13} strokeWidth={1.7} />
                两侧金额均可直接编辑，按当前汇率实时反算；结果保留各币种常用小数位。
              </p>
            </section>
          ) : (
            <section className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold tracking-tight text-ink">
                  {formatAmount(amountNumber ?? 0, fromCode)} {fromCode} 对照表
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  基准 {fromCode}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-line text-[11px] text-ink-faint">
                      <th className="py-2 pr-3 font-normal">币种</th>
                      <th className="py-2 pr-3 text-right font-normal">汇率</th>
                      <th className="py-2 text-right font-normal">折算金额</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tableRows.map((row) => (
                      <tr
                        key={row.code}
                        className={`border-b border-[var(--border-subtle)] text-[12px] ${
                          row.code === fromCode ? 'bg-elevated/50' : ''
                        }`}
                      >
                        <td className="py-2 pr-3">
                          <span className="font-mono text-[11px] text-ink-faint">{row.code}</span>
                          <span className="ml-1.5 text-ink-soft">{row.name}</span>
                        </td>
                        <td className="py-2 pr-3 text-right font-mono tabular-nums text-ink-soft">
                          {formatRate(row.rate)}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums text-ink">
                          {formatAmount(row.converted, row.code)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
                汇率为 1 {fromCode} 可兑换的目标币种数量；实际交易请以银行或支付机构牌价为准。
              </p>
            </section>
          ))}
      </div>
    </ToolLayout>
  );
}
