import { HeartPulse } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import {
  ACTIVITY_LEVELS,
  ACTIVITY_LEVEL_MAP,
  BMI_CUTOFFS,
  CN_BMI_CATEGORIES,
  SEX_LABELS,
  WHO_BMI_CATEGORIES,
  bmiGaugeRatio,
  calcBmi,
  calcBmr,
  calcTdee,
  classifyBmi,
  healthyWeightRange,
  type ActivityId,
  type BmiCategory,
  type BmiStandard,
  type Sex,
} from './engine/health';

const SEX_OPTIONS: readonly { value: Sex; label: string }[] = [
  { value: 'male', label: '男' },
  { value: 'female', label: '女' },
];

const ACTIVITY_SHORT_LABELS: Readonly<Record<ActivityId, string>> = {
  sedentary: '久坐',
  light: '轻度',
  moderate: '中度',
  active: '高度',
  'very-active': '极高',
};

const ACTIVITY_OPTIONS = ACTIVITY_LEVELS.map((level) => ({
  value: level.id,
  label: ACTIVITY_SHORT_LABELS[level.id],
}));

interface NumberFieldProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  unit: string;
  min?: number;
  max?: number;
  step?: number | 'any';
}

function NumberField({ label, value, onChange, unit, min = 0, max, step = 'any' }: NumberFieldProps) {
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
    </label>
  );
}

function MetricCard({
  label,
  value,
  unit,
  sub,
  highlight = false,
}: {
  label: string;
  value: string;
  unit: string;
  sub?: string;
  highlight?: boolean;
}) {
  return (
    <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 p-3">
      <p className="text-[11px] text-ink-faint">{label}</p>
      <p
        className={`mt-1 font-mono text-[22px] font-semibold tabular-nums ${
          highlight ? 'text-accent' : 'text-ink'
        }`}
      >
        {value}
        <span className="ml-1 text-[11px] font-normal text-ink-faint">{unit}</span>
      </p>
      {sub && <p className="mt-0.5 text-[10px] leading-relaxed text-ink-faint">{sub}</p>}
    </div>
  );
}

interface StandardView {
  id: BmiStandard;
  label: string;
  categories: readonly BmiCategory[];
  cutoffs: { under: number; overweight: number; obese: number };
}

const STANDARDS: readonly StandardView[] = [
  { id: 'cn', label: '中国标准', categories: CN_BMI_CATEGORIES, cutoffs: BMI_CUTOFFS.cn },
  { id: 'who', label: 'WHO 标准', categories: WHO_BMI_CATEGORIES, cutoffs: BMI_CUTOFFS.who },
];

export default function BmiBmr() {
  const [sex, setSex] = useState<Sex>('male');
  const [age, setAge] = useState(30);
  const [heightCm, setHeightCm] = useState(175);
  const [weightKg, setWeightKg] = useState(70);
  const [activity, setActivity] = useState<ActivityId>('moderate');

  const computed = useMemo(() => {
    try {
      const bmi = calcBmi(weightKg, heightCm);
      const bmr = calcBmr(sex, weightKg, heightCm, age);
      const tdee = calcTdee(bmr, activity);
      return {
        ok: true as const,
        bmi,
        bmr,
        tdee,
        cn: classifyBmi(bmi, 'cn'),
        who: classifyBmi(bmi, 'who'),
        cnRange: healthyWeightRange(heightCm, 'cn'),
        whoRange: healthyWeightRange(heightCm, 'who'),
        error: '',
      };
    } catch (caught) {
      return { ok: false as const, error: caught instanceof Error ? caught.message : '请输入有效的年龄、身高与体重' };
    }
  }, [sex, age, heightCm, weightKg, activity]);

  const level = ACTIVITY_LEVEL_MAP[activity];

  return (
    <ToolLayout
      toolId="bmi-bmr"
      title="BMI 与基础代谢计算"
      description="Mifflin-St Jeor 公式计算 BMR、5 档活动系数 TDEE，中国标准与 WHO 标准 BMI 分级及健康体重区间"
      runtime="local"
      category="calc"
      icon="HeartPulse"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="基础信息" hint="Mifflin-St Jeor">
          <div className="flex flex-col gap-1 text-[11px] text-ink-faint">
            性别
            <FluidSegmented
              layoutId="bmi-sex"
              ariaLabel="性别"
              options={SEX_OPTIONS}
              value={sex}
              onChange={setSex}
              compact
            />
          </div>
          <NumberField label="年龄" value={age} onChange={setAge} unit="岁" min={1} max={150} step={1} />
          <NumberField label="身高" value={heightCm} onChange={setHeightCm} unit="cm" min={50} max={300} step={0.1} />
          <NumberField label="体重" value={weightKg} onChange={setWeightKg} unit="kg" min={10} max={500} step={0.1} />
          <div className="flex flex-col gap-1 text-[11px] text-ink-faint">
            日常活动水平
            <FluidSegmented
              layoutId="bmi-activity"
              ariaLabel="日常活动水平"
              options={ACTIVITY_OPTIONS}
              value={activity}
              onChange={setActivity}
              compact
            />
            <span className="text-[10px] leading-relaxed text-ink-faint">
              {level.label} · 系数 {level.factor} · {level.description}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            男：10w + 6.25h − 5a + 5；女：10w + 6.25h − 5a − 161（w 为 kg，h 为 cm，a 为岁）。
          </p>
        </PanelSection>

        <PanelSection title="公式与分级说明" hint="仅供参考">
          <p className="text-[11px] leading-relaxed text-ink-faint">
            BMI = 体重(kg) ÷ 身高(m)²。中国成人标准：18.5 / 24 / 28；WHO 标准：18.5 / 25 / 30。
            结果仅用于健康管理参考，不能替代医生诊断；孕妇、儿童与运动员不适用通用 BMI 分级。
          </p>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        {!computed.ok ? (
          <p
            role="alert"
            className="rounded-[var(--radius-card)] border border-line bg-accent-soft px-4 py-3 text-[12px] leading-relaxed text-ink"
          >
            {computed.error}
          </p>
        ) : (          <>
            <PanelSection title="BMI 与分级" hint="双标准对照">
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <MetricCard
                  label="BMI"
                  value={computed.bmi!.toFixed(1)}
                  unit="kg/m²"
                  highlight
                  sub={`${SEX_LABELS[sex]} · ${weightKg} kg / ${heightCm} cm`}
                />
                <MetricCard
                  label="BMI 分类（中国标准）"
                  value={computed.cn!.label}
                  unit=""
                  sub={computed.cn!.range}
                  highlight={computed.cn!.id !== 'normal'}
                />
              </div>

              <div>
                <div
                  role="img"
                  aria-label={`BMI ${computed.bmi!.toFixed(1)}，中国标准分级为${computed.cn!.label}`}
                  className="relative h-2 rounded-[var(--radius-pill)] bg-elevated"
                >
                  <div
                    className="absolute inset-y-0 left-0 rounded-[var(--radius-pill)] bg-ink-soft/35"
                    style={{ width: `${bmiGaugeRatio(computed.bmi!) * 100}%` }}
                  />
                  <span
                    className="absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full border-2 border-surface bg-accent"
                    style={{ left: `calc(${bmiGaugeRatio(computed.bmi!) * 100}% - 7px)` }}
                  />
                </div>
                <div className="mt-1.5 flex justify-between font-mono text-[10px] tabular-nums text-ink-faint">
                  <span>15</span>
                  <span>18.5</span>
                  <span>24 / 25</span>
                  <span>28 / 30</span>
                  <span>40</span>
                </div>
              </div>

              <div className="flex flex-col gap-3">
                {STANDARDS.map((standard) => {
                  const current = standard.id === 'cn' ? computed.cn! : computed.who!;
                  const range = standard.id === 'cn' ? computed.cnRange! : computed.whoRange!;
                  const cutoffs = standard.cutoffs;
                  const currentIndex =
                    current.id === 'underweight'
                      ? 0
                      : current.id === 'normal'
                        ? 1
                        : current.id === 'overweight'
                          ? 2
                          : 3;
                  return (
                    <div key={standard.id} className="rounded-[var(--radius-control)] border border-line bg-elevated/40 p-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="text-[12px] font-semibold text-ink">{standard.label}</h3>
                        <span className="font-mono text-[10px] tabular-nums text-ink-faint">
                          健康体重 {range.minKg.toFixed(1)}–{range.maxKg.toFixed(1)} kg
                        </span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {standard.categories.map((category, index) => (
                          <span
                            key={category.id}
                            className={`rounded-[var(--radius-pill)] border px-2 py-0.5 text-[10px] transition-natural ${
                              index === currentIndex
                                ? 'border-accent bg-accent-soft text-ink'
                                : 'border-line bg-surface text-ink-faint'
                            }`}
                          >
                            {category.label}
                          </span>
                        ))}
                      </div>
                      <p className="mt-2 text-[11px] text-ink-soft">
                        当前：<span className="font-medium text-ink">{current.label}</span>
                        <span className="ml-1.5 font-mono text-[10px] tabular-nums text-ink-faint">
                          {current.range}
                        </span>
                      </p>
                      <p className="mt-1 font-mono text-[10px] tabular-nums text-ink-faint">
                        切点 {cutoffs.under} / {cutoffs.overweight} / {cutoffs.obese}
                        {standard.id === 'cn' ? '（中国成人）' : '（WHO）'}
                      </p>
                    </div>
                  );
                })}
              </div>
            </PanelSection>

            <PanelSection title="基础代谢与每日热量" hint={`当前系数 ${level.factor}`}>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <MetricCard
                  label="基础代谢 BMR"
                  value={Math.round(computed.bmr!).toLocaleString('zh-CN')}
                  unit="kcal / 天"
                  sub="静息状态下维持生命所需的最低热量"
                />
                <MetricCard
                  label="每日总消耗 TDEE"
                  value={Math.round(computed.tdee!).toLocaleString('zh-CN')}
                  unit="kcal / 天"
                  highlight
                  sub={`${level.label} · 活动系数 × ${level.factor}`}
                />
              </div>

              <ul className="flex flex-col gap-1.5">
                {ACTIVITY_LEVELS.map((item) => {
                  const tdee = calcTdee(computed.bmr!, item.id);
                  const active = item.id === activity;
                  return (
                    <li
                      key={item.id}
                      className={`flex items-center justify-between gap-3 rounded-[var(--radius-control)] border px-2.5 py-2 transition-natural ${
                        active ? 'border-accent bg-accent-soft' : 'border-line bg-elevated/40'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-[12px] text-ink">
                          {item.label}
                          <span className="ml-1.5 font-mono text-[10px] tabular-nums text-ink-faint">
                            × {item.factor}
                          </span>
                        </p>
                        <p className="truncate text-[10px] text-ink-faint">{item.description}</p>
                      </div>
                      <span className="shrink-0 font-mono text-[12px] tabular-nums text-ink">
                        {Math.round(tdee).toLocaleString('zh-CN')} kcal
                      </span>
                    </li>
                  );
                })}
              </ul>
              <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-faint">
                <HeartPulse size={13} strokeWidth={1.8} className="mt-0.5 shrink-0" />
                TDEE = BMR × 活动系数；增肌通常建议在 TDEE 上增加 10–20%，减脂建议减少 10–20%（请结合自身情况循序渐进）。
              </p>
            </PanelSection>
          </>
        )}
      </div>
    </ToolLayout>
  );
}
