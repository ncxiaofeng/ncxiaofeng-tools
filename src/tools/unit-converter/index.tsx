import { ArrowUpDown, Copy } from 'lucide-react';
import { useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { copyText } from '../../shared/utils/clipboard';
import {
  convert,
  findUnit,
  UNIT_CATEGORIES,
  type UnitCategory,
  type UnitDef,
} from './engine/units';

const CATEGORY_OPTIONS: readonly { value: UnitCategory; label: string }[] = UNIT_CATEGORIES.map(
  (category) => ({ value: category.id, label: category.name }),
);

function fmt(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e12 || abs < 1e-6) return value.toExponential(6);
  return Number(value.toPrecision(12)).toLocaleString('zh-CN', { maximumFractionDigits: 10 });
}

interface UnitSelectProps {
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
  units: readonly UnitDef[];
}

function UnitSelect({ ariaLabel, value, onChange, units }: UnitSelectProps) {
  return (
    <select
      aria-label={ariaLabel}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 w-full rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-[12px] text-ink focus:border-accent focus:outline-none"
    >
      {units.map((unit) => (
        <option key={unit.id} value={unit.id}>
          {unit.name}（{unit.symbol}）
        </option>
      ))}
    </select>
  );
}

export default function UnitConverter() {
  const [category, setCategory] = useState<UnitCategory>('length');
  const [fromId, setFromId] = useState('km');
  const [toId, setToId] = useState('m');
  const [value, setValue] = useState(1);
  const [copied, setCopied] = useState(false);

  const current = UNIT_CATEGORIES.find((candidate) => candidate.id === category)!;
  const from = findUnit(category, fromId) ?? current.units[0]!;
  const to = findUnit(category, toId) ?? current.units[1] ?? current.units[0]!;

  const result = convert(value, from, to, category);
  const oneUnit = convert(1, from, to, category);

  const changeCategory = (next: UnitCategory) => {
    setCategory(next);
    const group = UNIT_CATEGORIES.find((candidate) => candidate.id === next)!;
    setFromId(group.units[0]!.id);
    setToId(group.units[1]?.id ?? group.units[0]!.id);
  };

  const swap = () => {
    setFromId(toId);
    setToId(fromId);
  };

  const copyResult = async () => {
    const text = `${fmt(value)} ${from.symbol} = ${fmt(result)} ${to.symbol}`;
    if (await copyText(text)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    }
  };

  return (
    <ToolLayout
      toolId="unit-converter"
      title="全能单位换算"
      description="长度、面积、体积、质量、温度、速度、数据存储与时间，八类即时双向换算"
      runtime="local"
      category="calc"
      icon="Ruler"
      layout="split"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="换算类别" hint={`${current.units.length} 个单位`}>
          <FluidSegmented
            layoutId="unit-converter-category"
            ariaLabel="换算类别"
            options={CATEGORY_OPTIONS}
            value={category}
            onChange={changeCategory}
            compact
            className="flex-wrap"
          />
        </PanelSection>

        <PanelSection title="输入数值">
          <label className="flex flex-col gap-1.5 text-[12px] text-ink-soft">
            数值
            <input
              type="number"
              value={value}
              aria-label="输入数值"
              onChange={(event) => setValue(Number(event.target.value))}
              className="h-10 w-full rounded-[var(--radius-control)] border border-line bg-elevated px-3 text-right font-mono text-[15px] tabular-nums text-ink focus:border-accent focus:outline-none"
            />
          </label>
          <p className="text-[12px] leading-relaxed text-ink-faint">
            输入后立即换算，结果为近似值，按类别基准精度格式化显示。
          </p>
        </PanelSection>

        <PanelSection title="单位选择">
          <UnitSelect ariaLabel="来源单位" value={fromId} onChange={setFromId} units={current.units} />
          <div className="flex justify-center">
            <Button size="sm" icon={<ArrowUpDown size={14} />} onClick={swap}>
              互换单位
            </Button>
          </div>
          <UnitSelect ariaLabel="目标单位" value={toId} onChange={setToId} units={current.units} />
        </PanelSection>

        <PanelSection title="换算说明">
          {category === 'temperature' && (
            <p className="text-[12px] leading-relaxed text-ink-faint">
              温度以摄氏度为中间量换算：°F = °C × 9 / 5 + 32，K = °C + 273.15。绝对零度以下结果仅供参考。
            </p>
          )}
          {category === 'data' && (
            <p className="text-[12px] leading-relaxed text-ink-faint">
              十进制单位 KB / MB / GB / TB 按 1000 进位；二进制单位 KiB / MiB / GiB / TiB 按 1024 进位。1 GiB = 1024 MiB，而 1 GB = 1000 MB，两者并不相等。
            </p>
          )}
          {category !== 'temperature' && category !== 'data' && (
            <p className="text-[12px] leading-relaxed text-ink-faint">
              时间中的「月」按约 30 天、「年」按约 365 天估算；里、亩、斤等为中式常用单位。
            </p>
          )}
        </PanelSection>
      </div>

      <div className="flex flex-col gap-4">
        <section className="surface-card rounded-[var(--radius-card)] p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">换算结果</h2>
            <span className="text-[12px] text-ink-faint">{current.name}</span>
          </div>
          <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="break-all font-mono text-[22px] font-semibold tabular-nums text-ink">
              {fmt(result)}
            </span>
            <span className="text-[13px] text-ink-soft">
              {to.name}（{to.symbol}）
            </span>
          </div>
          <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
            <p className="text-[12px] text-ink-soft">
              1 {from.symbol} ={' '}
              <span className="font-mono tabular-nums text-ink">{fmt(oneUnit)}</span> {to.symbol}
            </p>
            <Button size="sm" icon={<Copy size={14} />} onClick={copyResult}>
              {copied ? '已复制' : '复制结果'}
            </Button>
          </div>
        </section>

        <section className="surface-card rounded-[var(--radius-card)] p-4">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">{from.name} 换算一览</h2>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">
              基于 {fmt(value)} {from.symbol}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {current.units.map((unit) => (
              <div
                key={unit.id}
                className="flex items-baseline justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2"
              >
                <span className="truncate text-[12px] text-ink-soft">{unit.name}</span>
                <span className="shrink-0 font-mono text-[12px] tabular-nums text-ink">
                  {fmt(convert(value, from, unit, category))}{' '}
                  <span className="text-ink-faint">{unit.symbol}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </ToolLayout>
  );
}
