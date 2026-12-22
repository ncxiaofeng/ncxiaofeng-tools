import { PiggyBank, Plus, Trash2, Zap } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { createId } from '../../shared/utils/id';
import {
  calcApr,
  calcCompound,
  compareUnitPrices,
  estimateElectricity,
  type AprResult,
  type CompoundResult,
  type ElectricityResult,
  type PriceItem,
  type PriceComparisonRow,
} from './engine/finance';

type FinanceMode = 'compound' | 'apr' | 'compare';

const MODE_OPTIONS: readonly { value: FinanceMode; label: string }[] = [
  { value: 'compound', label: '复利定投' },
  { value: 'apr', label: '分期 APR' },
  { value: 'compare', label: '比价电费' },
];

interface PriceRow {
  id: string;
  name: string;
  price: string;
  quantity: string;
  unit: string;
}

const DEFAULT_PRICE_ROWS: PriceRow[] = [
  { id: 'price-1', name: '规格 A', price: '12.9', quantity: '500', unit: 'g' },
  { id: 'price-2', name: '规格 B', price: '19.9', quantity: '1000', unit: 'g' },
  { id: 'price-3', name: '规格 C', price: '29.9', quantity: '1500', unit: 'g' },
];

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  unit: string;
  min?: number;
  max?: number;
  step?: number | 'any';
  hint?: string;
}

function NumberField({ label, value, onChange, unit, min = 0, max, step = 'any', hint }: NumberFieldProps) {
  return (
    <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
      {label}
      <span className="flex items-center gap-1.5">
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={Number.isFinite(value) ? value : ''}
          aria-label={label}
          onChange={(event) => onChange(event.target.value === '' ? 0 : Number(event.target.value))}
          className="h-9 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-right font-mono text-[13px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
        />
        <span className="w-14 shrink-0 text-[10px] text-ink-faint">{unit}</span>
      </span>
      {hint && <span className="text-[10px] leading-relaxed text-ink-faint">{hint}</span>}
    </label>
  );
}

function formatMoney(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

function formatPercent(decimal: number, digits = 2): string {
  if (!Number.isFinite(decimal)) return '—';
  return `${(decimal * 100).toFixed(digits)}%`;
}

function StatCard({
  label,
  value,
  sub,
  highlight = false,
}: {
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
}) {
  return (
    <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 p-3">
      <p className="text-[11px] text-ink-faint">{label}</p>
      <p
        className={`mt-1 font-mono text-[18px] font-semibold tabular-nums ${
          highlight ? 'text-accent' : 'text-ink'
        }`}
      >
        {value}
      </p>
      {sub && <p className="mt-0.5 text-[10px] text-ink-faint">{sub}</p>}
    </div>
  );
}

function ErrorNote({ message }: { message: string }) {
  return (
    <p role="alert" className="rounded-[var(--radius-control)] border border-line bg-accent-soft px-3 py-2 text-[12px] leading-relaxed text-ink">
      {message}
    </p>
  );
}

export default function FinanceCalc() {
  const [mode, setMode] = useState<FinanceMode>('compound');

  const [principal, setPrincipal] = useState(100000);
  const [monthlyContribution, setMonthlyContribution] = useState(2000);
  const [annualRatePct, setAnnualRatePct] = useState(6);
  const [years, setYears] = useState(10);

  const [loanPrincipal, setLoanPrincipal] = useState(10000);
  const [payment, setPayment] = useState(1000);
  const [periods, setPeriods] = useState(12);

  const [priceRows, setPriceRows] = useState<PriceRow[]>(DEFAULT_PRICE_ROWS);
  const [watts, setWatts] = useState(1500);
  const [hoursPerDay, setHoursPerDay] = useState(4);
  const [pricePerKwh, setPricePerKwh] = useState(0.6);
  const [daysPerMonth, setDaysPerMonth] = useState(30);

  const compound = useMemo<{ result: CompoundResult | null; error: string }>(() => {
    try {
      return {
        result: calcCompound({
          principal,
          monthlyContribution,
          annualRatePct,
          years,
        }),
        error: '',
      };
    } catch (caught) {
      return { result: null, error: caught instanceof Error ? caught.message : '参数有误' };
    }
  }, [principal, monthlyContribution, annualRatePct, years]);

  const apr = useMemo<{ result: AprResult | null; error: string }>(() => {
    try {
      return {
        result: calcApr({ principal: loanPrincipal, payment, periods }),
        error: '',
      };
    } catch (caught) {
      return { result: null, error: caught instanceof Error ? caught.message : '参数有误' };
    }
  }, [loanPrincipal, payment, periods]);

  const priceItems = useMemo<PriceItem[]>(
    () =>
      priceRows.map((row) => ({
        id: row.id,
        name: row.name.trim() || '未命名商品',
        price: Number(row.price),
        quantity: Number(row.quantity),
        unit: row.unit.trim() || '件',
      })),
    [priceRows],
  );
  const priceResults = useMemo<PriceComparisonRow[]>(() => compareUnitPrices(priceItems), [priceItems]);
  const cheapest = priceResults[0];

  const electricity = useMemo<{ result: ElectricityResult | null; error: string }>(() => {
    try {
      return {
        result: estimateElectricity({ watts, hoursPerDay, pricePerKwh, daysPerMonth }),
        error: '',
      };
    } catch (caught) {
      return { result: null, error: caught instanceof Error ? caught.message : '参数有误' };
    }
  }, [watts, hoursPerDay, pricePerKwh, daysPerMonth]);

  const updatePriceRow = (id: string, patch: Partial<PriceRow>) => {
    setPriceRows((rows) => rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  };

  return (
    <ToolLayout
      toolId="finance-calc"
      title="理财计算器"
      description="复利与每月定投收益、分期真实年化 APR（IRR 反推）、多规格比价与电费估算，全部本地即时计算"
      runtime="local"
      category="calc"
      icon="PiggyBank"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="计算模式" hint="三合一">
          <FluidSegmented
            layoutId="finance-mode"
            ariaLabel="计算模式"
            options={MODE_OPTIONS}
            value={mode}
            onChange={setMode}
            compact
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">
            {mode === 'compound' && '一次性本金与每月定投，按年化收益率逐月复利，查看期末总额与逐年明细。'}
            {mode === 'apr' && '根据借款总额、每期等额还款额与期数，用 IRR 反推真实月利率与年化成本。'}
            {mode === 'compare' && '多规格商品换算单位单价找出最划算项，并估算电器的日 / 月 / 年电费。'}
          </p>
        </PanelSection>

        {mode === 'compound' && (
          <PanelSection title="复利与定投参数" hint="按月复利">
            <NumberField
              label="一次性本金"
              value={principal}
              onChange={setPrincipal}
              unit="元"
              step={1000}
              hint="期初一次性投入，可为 0"
            />
            <NumberField
              label="每月定投"
              value={monthlyContribution}
              onChange={setMonthlyContribution}
              unit="元 / 月"
              step={100}
            />
            <NumberField
              label="年化收益率"
              value={annualRatePct}
              onChange={setAnnualRatePct}
              unit="%"
              min={-100}
              step={0.1}
              hint="支持 -100% 到 1000%"
            />
            <NumberField
              label="投资年限"
              value={years}
              onChange={setYears}
              unit="年"
              min={0.1}
              max={80}
              step={1}
            />
            <p className="text-[11px] leading-relaxed text-ink-faint">
              每月末先计息再投入当月定投；年化收益率按月折算为 年化 / 12。
            </p>
          </PanelSection>
        )}

        {mode === 'apr' && (
          <PanelSection title="分期参数" hint="等额本息">
            <NumberField label="借款总额" value={loanPrincipal} onChange={setLoanPrincipal} unit="元" step={1000} />
            <NumberField label="每期还款额" value={payment} onChange={setPayment} unit="元 / 期" step={100} />
            <NumberField
              label="期数"
              value={periods}
              onChange={(value) => setPeriods(Math.round(value))}
              unit="期"
              min={1}
              max={600}
              step={1}
            />
            <p className="text-[11px] leading-relaxed text-ink-faint">
              求解 P = A × (1 − (1 + r)^−n) / r 的月利率 r：名义年化 = 12 × r，有效年化 = (1 + r)^12 − 1。
              该有效年化即包含复利效应的真实分期成本（IRR 口径）。
            </p>
          </PanelSection>
        )}

        {mode === 'compare' && (
          <>
            <PanelSection title="商品比价" hint={`${priceRows.length} 个规格`}>
              <div className="flex flex-col gap-2">
                {priceRows.map((row) => (
                  <div key={row.id} className="rounded-[var(--radius-control)] border border-line bg-elevated/50 p-2">
                    <div className="flex items-center gap-1.5">
                      <input
                        value={row.name}
                        onChange={(event) => updatePriceRow(row.id, { name: event.target.value })}
                        placeholder="商品名称"
                        aria-label="商品名称"
                        className="h-8 min-w-0 flex-1 rounded-[var(--radius-control)] border border-line bg-surface px-2 text-[12px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
                      />
                      <button
                        type="button"
                        aria-label={`删除商品 ${row.name || '未命名'}`}
                        onClick={() => setPriceRows((rows) => rows.filter((item) => item.id !== row.id))}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-faint transition-natural hover:bg-surface hover:text-accent"
                      >
                        <Trash2 size={14} strokeWidth={1.8} />
                      </button>
                    </div>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={row.price}
                        onChange={(event) => updatePriceRow(row.id, { price: event.target.value })}
                        placeholder="价格"
                        aria-label="商品价格"
                        className="h-8 rounded-[var(--radius-control)] border border-line bg-surface px-2 text-right font-mono text-[12px] tabular-nums text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
                      />
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={row.quantity}
                        onChange={(event) => updatePriceRow(row.id, { quantity: event.target.value })}
                        placeholder="数量"
                        aria-label="商品数量"
                        className="h-8 rounded-[var(--radius-control)] border border-line bg-surface px-2 text-right font-mono text-[12px] tabular-nums text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
                      />
                      <input
                        value={row.unit}
                        onChange={(event) => updatePriceRow(row.id, { unit: event.target.value })}
                        maxLength={8}
                        placeholder="单位"
                        aria-label="商品单位"
                        className="h-8 min-w-0 rounded-[var(--radius-control)] border border-line bg-surface px-2 text-[12px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
                      />
                    </div>
                  </div>
                ))}
              </div>
              <Button
                size="sm"
                icon={<Plus size={14} strokeWidth={2} />}
                onClick={() =>
                  setPriceRows((rows) => [
                    ...rows,
                    { id: createId('price'), name: '', price: '', quantity: '1', unit: '件' },
                  ])
                }
              >
                添加规格
              </Button>
            </PanelSection>

            <PanelSection title="电费估算参数" hint="元 / kWh">
              <NumberField label="电器功率" value={watts} onChange={setWatts} unit="W" step={100} hint="例如空调 1500W、冰箱 100W" />
              <NumberField label="每日使用" value={hoursPerDay} onChange={setHoursPerDay} unit="小时 / 天" max={24} step={0.5} />
              <NumberField label="电价" value={pricePerKwh} onChange={setPricePerKwh} unit="元 / kWh" step={0.05} />
              <NumberField label="每月天数" value={daysPerMonth} onChange={setDaysPerMonth} unit="天" min={1} max={31} step={1} />
            </PanelSection>
          </>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        {mode === 'compound' && (
          <>
            {compound.result ? (
              <>
                <PanelSection title="收益概览" hint={`${compound.result.months} 个月`}>
                  <div className="grid grid-cols-2 gap-2.5">
                    <StatCard
                      label="期末总额"
                      value={`¥ ${formatMoney(compound.result.finalAmount)}`}
                      highlight
                      sub="本金 + 定投 + 全部收益"
                    />
                    <StatCard
                      label="投入本金"
                      value={`¥ ${formatMoney(compound.result.totalInvested)}`}
                      sub="一次性本金 + 每月定投累计"
                    />
                    <StatCard
                      label="总收益"
                      value={`¥ ${formatMoney(compound.result.totalInterest)}`}
                      sub={
                        compound.result.totalInvested > 0
                          ? `累计收益率 ${(
                              (compound.result.totalInterest / compound.result.totalInvested) *
                              100
                            ).toFixed(2)}%`
                          : undefined
                      }
                    />
                    <StatCard
                      label="收益倍数"
                      value={
                        compound.result.totalInvested > 0
                          ? `${(compound.result.finalAmount / compound.result.totalInvested).toFixed(2)}×`
                          : '—'
                      }
                      sub="期末总额 ÷ 投入本金"
                    />
                  </div>
                </PanelSection>

                <PanelSection title="逐年明细" hint={`${compound.result.years.length} 期`}>
                  <div className="max-h-[420px] overflow-auto rounded-[var(--radius-control)] border border-line">
                    <table className="w-full border-collapse text-left text-[11px] tabular-nums">
                      <thead className="sticky top-0 bg-elevated text-ink-faint">
                        <tr>
                          <th scope="col" className="px-3 py-2 font-medium">时间</th>
                          <th scope="col" className="px-3 py-2 text-right font-medium">期末总额</th>
                          <th scope="col" className="px-3 py-2 text-right font-medium">累计投入</th>
                          <th scope="col" className="px-3 py-2 text-right font-medium">累计收益</th>
                        </tr>
                      </thead>
                      <tbody>
                        {compound.result.years.map((row) => (
                          <tr key={row.year} className="border-t border-line">
                            <td className="px-3 py-1.5 text-ink-soft">
                              {Number.isInteger(row.year) ? `第 ${row.year} 年` : `第 ${Math.round(row.year * 12)} 个月`}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono text-ink">{formatMoney(row.balance)}</td>
                            <td className="px-3 py-1.5 text-right font-mono text-ink-soft">{formatMoney(row.contributed)}</td>
                            <td className="px-3 py-1.5 text-right font-mono text-ink-soft">{formatMoney(row.interest)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-[11px] leading-relaxed text-ink-faint">
                    期末总额 = 本金 × (1 + i)^n + 定投 × ((1 + i)^n − 1) / i，其中 i 为月利率、n 为总月数。
                  </p>
                </PanelSection>
              </>
            ) : (
              <ErrorNote message={compound.error} />
            )}
          </>
        )}

        {mode === 'apr' && (
          <>
            {apr.result ? (
              <>
                <PanelSection title="真实年化成本" hint="IRR 反推">
                  <div className="grid grid-cols-2 gap-2.5">
                    <StatCard
                      label="有效年化 APR"
                      value={formatPercent(apr.result.effectiveApr)}
                      highlight
                      sub="(1 + 月利率)^12 − 1"
                    />
                    <StatCard label="名义年化" value={formatPercent(apr.result.nominalApr)} sub="月利率 × 12" />
                    <StatCard label="月利率" value={formatPercent(apr.result.monthlyRate, 4)} sub="每期实际资金成本" />
                    <StatCard
                      label="总利息"
                      value={`¥ ${formatMoney(apr.result.totalInterest)}`}
                      sub={`总还款 ¥ ${formatMoney(apr.result.totalRepayment)}`}
                    />
                  </div>
                  <p className="text-[11px] leading-relaxed text-ink-faint">
                    反推精度：将求得的月利率代回等额本息现值公式，与借款总额的误差恒定小于 0.01%。
                    当每期还款额 × 期数恰好等于借款总额时年化为 0%；小于借款总额时不存在非负利率解。
                  </p>
                </PanelSection>
                <PanelSection title="口径说明" hint="如何理解">
                  <dl className="grid grid-cols-1 gap-2 text-[12px] sm:grid-cols-2">
                    <div className="rounded-[var(--radius-control)] border border-line bg-elevated/50 p-3">
                      <dt className="text-[11px] text-ink-faint">名义年化</dt>
                      <dd className="mt-1 font-mono tabular-nums text-ink">{formatPercent(apr.result.nominalApr)}</dd>
                      <dd className="mt-1 text-[10px] leading-relaxed text-ink-faint">
                        简单把月利率乘以 12，不考虑利息的复利效应。
                      </dd>
                    </div>
                    <div className="rounded-[var(--radius-control)] border border-line bg-elevated/50 p-3">
                      <dt className="text-[11px] text-ink-faint">有效年化（真实成本）</dt>
                      <dd className="mt-1 font-mono tabular-nums text-ink">{formatPercent(apr.result.effectiveApr)}</dd>
                      <dd className="mt-1 text-[10px] leading-relaxed text-ink-faint">
                        考虑每月资金时间价值后的复利年化，是横向比较分期产品时应看的数字。
                      </dd>
                    </div>
                  </dl>
                </PanelSection>
              </>
            ) : (
              <ErrorNote message={apr.error} />
            )}
          </>
        )}

        {mode === 'compare' && (
          <>
            <PanelSection title="比价结果" hint={cheapest ? `最划算：${cheapest.name}` : '暂无有效规格'}>
              {priceResults.length === 0 ? (
                <p className="py-2 text-[12px] leading-relaxed text-ink-faint">
                  请至少填写一个价格与数量均大于 0 的商品规格。
                </p>
              ) : (
                <div className="overflow-x-auto rounded-[var(--radius-control)] border border-line">
                  <table className="w-full border-collapse text-left text-[11px] tabular-nums">
                    <thead className="bg-elevated text-ink-faint">
                      <tr>
                        <th scope="col" className="px-3 py-2 font-medium">商品</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">价格</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">数量</th>
                        <th scope="col" className="px-3 py-2 text-right font-medium">单位单价</th>
                      </tr>
                    </thead>
                    <tbody>
                      {priceResults.map((row) => (
                        <tr key={row.id} className="border-t border-line">
                          <td className="px-3 py-2 text-ink">
                            <span className="inline-flex items-center gap-1.5">
                              {row.name}
                              {row.isBest && (
                                <span className="rounded-[var(--radius-pill)] bg-accent-soft px-1.5 py-0.5 text-[10px] text-accent">
                                  最划算
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-ink-soft">
                            ¥ {formatMoney(row.price)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono text-ink-soft">
                            {row.quantity} {row.unit}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-mono ${
                              row.isBest ? 'text-accent' : 'text-ink'
                            }`}
                          >
                            {row.unitPriceLabel}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-[11px] leading-relaxed text-ink-faint">
                单位单价 = 价格 ÷ 数量；仅统计价格与数量均大于 0 的规格，并列最低价会同时高亮。
              </p>
            </PanelSection>

            <PanelSection title="电费估算结果" hint="按当前参数">
              {electricity.result ? (
                <>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <StatCard
                      label="每天"
                      value={`¥ ${formatMoney(electricity.result.dailyCost)}`}
                      sub={`${electricity.result.dailyKwh.toFixed(2)} kWh`}
                    />
                    <StatCard
                      label="每月"
                      value={`¥ ${formatMoney(electricity.result.monthlyCost)}`}
                      sub={`${electricity.result.monthlyKwh.toFixed(2)} kWh · 按 ${daysPerMonth} 天`}
                      highlight
                    />
                    <StatCard
                      label="每年"
                      value={`¥ ${formatMoney(electricity.result.yearlyCost)}`}
                      sub={`${electricity.result.yearlyKwh.toFixed(2)} kWh · 按 365 天`}
                    />
                  </div>
                  <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-faint">
                    <Zap size={13} strokeWidth={1.8} className="mt-0.5 shrink-0" />
                    日耗电 = 功率(W) ÷ 1000 × 每日小时数；年电费按 365 天估算。以上为理论值，实际受功率档位与待机功耗影响。
                  </p>
                </>
              ) : (
                <ErrorNote message={electricity.error} />
              )}
            </PanelSection>
          </>
        )}

        <p className="flex items-center gap-1.5 text-[10px] leading-relaxed text-ink-faint">
          <PiggyBank size={13} strokeWidth={1.7} />
          所有计算均在浏览器本地完成，结果仅供理财参考，不构成投资建议。
        </p>
      </div>
    </ToolLayout>
  );
}
