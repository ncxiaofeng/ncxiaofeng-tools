import { Copy } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { copyText } from '../../shared/utils/clipboard';
import {
  calcCombination,
  calcPlan,
  calcPrepayment,
  type MortgageInput,
  type PrepayResult,
  type PrepayStrategy,
  type RepayMethod,
} from './engine/mortgage';

type LoanType = 'commercial' | 'fund' | 'combination';

const LOAN_OPTIONS: readonly { value: LoanType; label: string }[] = [
  { value: 'commercial', label: '商业贷' },
  { value: 'fund', label: '公积金' },
  { value: 'combination', label: '组合贷' },
];

const METHOD_OPTIONS: readonly { value: RepayMethod; label: string }[] = [
  { value: 'equal-principal-interest', label: '等额本息' },
  { value: 'equal-principal', label: '等额本金' },
];

const STRATEGY_OPTIONS: readonly { value: PrepayStrategy; label: string }[] = [
  { value: 'shorten-term', label: '缩短年限' },
  { value: 'reduce-payment', label: '减少月供' },
];

function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('zh-CN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  unit: string;
  min?: number;
  step?: number | 'any';
}

function NumberField({ label, value, onChange, unit, min = 0, step = 'any' }: NumberFieldProps) {
  return (
    <label className="flex items-center justify-between gap-3 text-[12px] text-ink-soft">
      <span>{label}</span>
      <span className="flex items-center gap-1.5">
        <input
          type="number"
          min={min}
          step={step}
          value={value}
          aria-label={label}
          onChange={(event) => onChange(Number(event.target.value))}
          className="h-8 w-24 rounded-[var(--radius-control)] border border-line bg-elevated px-2 text-right font-mono tabular-nums text-ink focus:border-accent focus:outline-none"
        />
        <span className="w-10 text-ink-faint">{unit}</span>
      </span>
    </label>
  );
}

interface StatCardProps {
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
}

function StatCard({ label, value, sub, highlight = false }: StatCardProps) {
  return (
    <div className="surface-card rounded-[var(--radius-card)] p-4">
      <p className="text-[12px] text-ink-soft">{label}</p>
      <p
        className={`mt-1.5 font-mono text-[15px] font-semibold tabular-nums ${
          highlight ? 'text-accent' : 'text-ink'
        }`}
      >
        {value}
      </p>
      {sub && <p className="mt-1 text-[11px] text-ink-faint">{sub}</p>}
    </div>
  );
}

export default function MortgageCalc() {
  const [loanType, setLoanType] = useState<LoanType>('commercial');
  const [method, setMethod] = useState<RepayMethod>('equal-principal-interest');
  const [principalWan, setPrincipalWan] = useState(100);
  const [rate, setRate] = useState(4.2);
  const [years, setYears] = useState(30);
  const [fundPrincipalWan, setFundPrincipalWan] = useState(50);
  const [fundRate, setFundRate] = useState(3.1);
  const [fundYears, setFundYears] = useState(30);
  const [prepayMonth, setPrepayMonth] = useState(60);
  const [prepayAmountWan, setPrepayAmountWan] = useState(20);
  const [strategy, setStrategy] = useState<PrepayStrategy>('shorten-term');
  const [prepayResult, setPrepayResult] = useState<PrepayResult | null>(null);
  const [prepayError, setPrepayError] = useState('');
  const [copied, setCopied] = useState(false);

  // 任一参数变动后，旧的提前还贷测算结果即失效。
  useEffect(() => {
    setPrepayResult(null);
    setPrepayError('');
  }, [
    loanType,
    method,
    principalWan,
    rate,
    years,
    fundPrincipalWan,
    fundRate,
    fundYears,
    prepayMonth,
    prepayAmountWan,
    strategy,
  ]);

  const { plan, error } = useMemo(() => {
    try {
      const commercial: MortgageInput = {
        principal: principalWan * 10_000,
        annualRate: rate,
        months: Math.round(years * 12),
        method,
      };
      const fund: MortgageInput = {
        principal: fundPrincipalWan * 10_000,
        annualRate: fundRate,
        months: Math.round(fundYears * 12),
        method,
      };
      if (loanType === 'commercial') return { plan: calcPlan(commercial), error: '' };
      if (loanType === 'fund') return { plan: calcPlan(fund), error: '' };
      return { plan: calcCombination(commercial, fund), error: '' };
    } catch (caught) {
      return { plan: null, error: caught instanceof Error ? caught.message : '参数有误' };
    }
  }, [loanType, method, principalWan, rate, years, fundPrincipalWan, fundRate, fundYears]);

  const runPrepay = () => {
    // 提前还贷测算统一按等额本息口径建模，缩短年限策略需要固定月供。
    const base: MortgageInput = loanType === 'fund'
      ? {
          principal: fundPrincipalWan * 10_000,
          annualRate: fundRate,
          months: Math.round(fundYears * 12),
          method: 'equal-principal-interest',
        }
      : {
          principal: principalWan * 10_000,
          annualRate: rate,
          months: Math.round(years * 12),
          method: 'equal-principal-interest',
        };
    try {
      setPrepayResult(
        calcPrepayment({
          base,
          prepayMonth,
          prepayAmount: prepayAmountWan * 10_000,
          strategy,
        }),
      );
    } catch (caught) {
      setPrepayResult(null);
      setPrepayError(caught instanceof Error ? caught.message : '测算失败');
    }
  };

  const copySchedule = async () => {
    if (!plan) return;
    const lines = [
      '期数\t月供\t本金\t利息\t剩余本金',
      ...plan.rows.map((row) =>
        [row.month, row.payment.toFixed(2), row.principal.toFixed(2), row.interest.toFixed(2), row.balance.toFixed(2)].join('\t'),
      ),
    ];
    if (await copyText(lines.join('\n'))) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    }
  };

  return (
    <ToolLayout
      toolId="mortgage-calc"
      title="房贷与提前还贷计算器"
      description="商业贷 / 公积金 / 组合贷逐月还款计划，提前还贷省息一键测算"
      runtime="local"
      category="calc"
      icon="Calculator"
      layout="split"
      headerActions={
        plan ? (
          <Button size="sm" icon={<Copy size={14} />} onClick={copySchedule}>
            {copied ? '已复制' : '复制计划表'}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="贷款类型">
          <FluidSegmented
            layoutId="mortgage-loan-type"
            ariaLabel="贷款类型"
            options={LOAN_OPTIONS}
            value={loanType}
            onChange={setLoanType}
            compact
          />
        </PanelSection>

        <PanelSection title="还款方式">
          <FluidSegmented
            layoutId="mortgage-repay-method"
            ariaLabel="还款方式"
            options={METHOD_OPTIONS}
            value={method}
            onChange={setMethod}
            compact
          />
        </PanelSection>

        {(loanType === 'commercial' || loanType === 'combination') && (
          <PanelSection title="商业贷款" hint="金额单位：万元">
            <NumberField label="贷款金额" unit="万元" value={principalWan} onChange={setPrincipalWan} />
            <NumberField label="年利率" unit="%" value={rate} onChange={setRate} />
            <NumberField label="贷款年限" unit="年" value={years} onChange={setYears} min={1} />
          </PanelSection>
        )}

        {(loanType === 'fund' || loanType === 'combination') && (
          <PanelSection title="公积金贷款" hint="金额单位：万元">
            <NumberField label="贷款金额" unit="万元" value={fundPrincipalWan} onChange={setFundPrincipalWan} />
            <NumberField label="年利率" unit="%" value={fundRate} onChange={setFundRate} />
            <NumberField label="贷款年限" unit="年" value={fundYears} onChange={setFundYears} min={1} />
          </PanelSection>
        )}

        <PanelSection title="提前还贷测算" hint="按等额本息口径">
          <NumberField label="还款期数" unit="期" value={prepayMonth} onChange={setPrepayMonth} min={1} />
          <NumberField label="提前还款" unit="万元" value={prepayAmountWan} onChange={setPrepayAmountWan} />
          <FluidSegmented
            layoutId="mortgage-prepay-strategy"
            ariaLabel="提前还贷策略"
            options={STRATEGY_OPTIONS}
            value={strategy}
            onChange={setStrategy}
            compact
          />
          <Button variant="primary" onClick={runPrepay} className="w-full">
            计算提前还贷
          </Button>
          {loanType === 'combination' && (
            <p className="text-[12px] leading-relaxed text-ink-faint">
              组合贷的提前还贷测算以商业贷部分为基准。
            </p>
          )}
          {prepayError && <p className="text-[12px] text-accent">{prepayError}</p>}
        </PanelSection>
      </div>

      <div className="flex flex-col gap-4">
        {error ? (
          <div className="surface-card rounded-[var(--radius-card)] p-6 text-center text-[13px] text-accent">
            {error}
          </div>
        ) : plan ? (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <StatCard
                label="月供"
                value={`¥ ${fmt(plan.firstPayment)}`}
                sub={method === 'equal-principal' ? '首期月供' : '每月月供'}
              />
              <StatCard
                label="支付利息"
                value={`¥ ${fmt(plan.totalInterest)}`}
                sub={`共 ${plan.rows.length} 期`}
              />
              <StatCard
                label="还款总额"
                value={`¥ ${fmt(plan.totalPayment)}`}
                sub="本金 + 利息"
              />
            </div>

            <section className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">逐月还款计划</h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  共 {plan.rows.length} 期 · 单位：元
                </span>
              </div>
              <div className="max-h-[420px] overflow-auto rounded-[var(--radius-control)] border border-line">
                <table className="w-full border-collapse text-[12px] tabular-nums">
                  <thead className="sticky top-0 bg-elevated text-ink-soft">
                    <tr>
                      <th scope="col" className="px-3 py-2 text-left font-medium">期数</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">月供</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">本金</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">利息</th>
                      <th scope="col" className="px-3 py-2 text-right font-medium">剩余本金</th>
                    </tr>
                  </thead>
                  <tbody className="text-ink">
                    {plan.rows.map((row) => (
                      <tr key={row.month} className="border-t border-line">
                        <td className="px-3 py-1.5 text-left font-mono text-ink-soft">{row.month}</td>
                        <td className="px-3 py-1.5 text-right">{fmt(row.payment)}</td>
                        <td className="px-3 py-1.5 text-right">{fmt(row.principal)}</td>
                        <td className="px-3 py-1.5 text-right">{fmt(row.interest)}</td>
                        <td className="px-3 py-1.5 text-right">{fmt(row.balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {prepayResult && (
              <section className="surface-card rounded-[var(--radius-card)] p-4">
                <div className="mb-3 flex items-baseline justify-between gap-2">
                  <h2 className="text-[13px] font-semibold text-ink">提前还贷测算结果</h2>
                  <span className="font-mono text-[11px] text-ink-faint">
                    第 {prepayMonth} 期 · 提前 {fmt(prepayAmountWan, 1)} 万元
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  <StatCard label="原剩余利息" value={`¥ ${fmt(prepayResult.originalRemainingInterest)}`} />
                  <StatCard label="新剩余利息" value={`¥ ${fmt(prepayResult.newRemainingInterest)}`} />
                  <StatCard label="节省利息" value={`¥ ${fmt(prepayResult.savedInterest)}`} highlight />
                  <StatCard label="新月供" value={`¥ ${fmt(prepayResult.newMonthlyPayment)}`} />
                  <StatCard label="新期数" value={`${prepayResult.newMonths} 期`} />
                </div>
              </section>
            )}
          </>
        ) : null}
      </div>
    </ToolLayout>
  );
}
