import { CalendarClock, Check, Clock, Copy, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { copyText } from '../../shared/utils/clipboard';
import {
  composeCronExpression,
  CRON_PRESETS,
  formatCountdown,
  formatRunDate,
  getNextRuns,
  parseCron,
  type CronFieldKey,
} from './engine';

type CronMode = '5' | '6';
type BuilderPattern = 'every' | 'step' | 'range' | 'specific';

interface FieldMeta {
  key: CronFieldKey;
  label: string;
  min: number;
  max: number;
  unit: string;
  names?: readonly string[];
}

const ALL_FIELD_META: readonly FieldMeta[] = [
  { key: 'second', label: '秒', min: 0, max: 59, unit: '秒' },
  { key: 'minute', label: '分', min: 0, max: 59, unit: '分' },
  { key: 'hour', label: '时', min: 0, max: 23, unit: '时' },
  { key: 'dayOfMonth', label: '日', min: 1, max: 31, unit: '日' },
  { key: 'month', label: '月', min: 1, max: 12, unit: '月' },
  {
    key: 'dayOfWeek',
    label: '周',
    min: 0,
    max: 6,
    unit: '天',
    names: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'],
  },
] as const;

const MODE_OPTIONS: ReadonlyArray<{ value: CronMode; label: string }> = [
  { value: '5', label: '标准 5 位' },
  { value: '6', label: '带秒 6 位' },
];

const PATTERN_OPTIONS: ReadonlyArray<{ value: BuilderPattern; label: string }> = [
  { value: 'every', label: '每单位 (*)' },
  { value: 'step', label: '周期步长' },
  { value: 'range', label: '连续区间' },
  { value: 'specific', label: '指定多选' },
];

function splitRawFields(expression: string): {
  hasSeconds: boolean;
  parts: Record<CronFieldKey, string>;
} {
  const tokens = expression.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 6) {
    return {
      hasSeconds: true,
      parts: {
        second: tokens[0] ?? '0',
        minute: tokens[1] ?? '*',
        hour: tokens[2] ?? '*',
        dayOfMonth: tokens[3] ?? '*',
        month: tokens[4] ?? '*',
        dayOfWeek: tokens[5] ?? '*',
      },
    };
  }
  return {
    hasSeconds: false,
    parts: {
      second: '0',
      minute: tokens[0] ?? '*',
      hour: tokens[1] ?? '*',
      dayOfMonth: tokens[2] ?? '*',
      month: tokens[3] ?? '*',
      dayOfWeek: tokens[4] ?? '*',
    },
  };
}

function detectFieldPattern(raw: string): BuilderPattern {
  const trimmed = raw.trim();
  if (trimmed === '*' || trimmed === '?') return 'every';
  if (trimmed.includes('/')) return 'step';
  if (/^\d+-\d+$/.test(trimmed)) return 'range';
  return 'specific';
}

export default function CronParserTool() {
  const [expression, setExpression] = useState('0 9 * * 1-5');
  const [activeField, setActiveField] = useState<CronFieldKey>('minute');
  const [now, setNow] = useState(() => new Date());
  const [copiedExpr, setCopiedExpr] = useState(false);

  // 每秒刷新一次倒计时
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const parsed = useMemo(() => parseCron(expression), [expression]);
  const rawState = useMemo(() => splitRawFields(expression), [expression]);
  const mode: CronMode = parsed.ok
    ? parsed.cron.hasSeconds
      ? '6'
      : '5'
    : rawState.hasSeconds
      ? '6'
      : '5';

  const visibleFields = useMemo(
    () => (mode === '6' ? ALL_FIELD_META : ALL_FIELD_META.slice(1)),
    [mode],
  );

  // 切换到 5 位模式时，若当前选中秒字段则自动切到分
  useEffect(() => {
    if (mode === '5' && activeField === 'second') {
      setActiveField('minute');
    }
  }, [mode, activeField]);

  const nextRuns = useMemo(() => {
    if (!parsed.ok) return [];
    return getNextRuns(parsed.cron, 10, now);
  }, [parsed, now]);

  const currentMeta =
    ALL_FIELD_META.find((item) => item.key === activeField) ?? ALL_FIELD_META[1]!;
  const currentRaw = parsed.ok
    ? parsed.cron.fields[activeField].raw
    : rawState.parts[activeField];
  const currentPattern = detectFieldPattern(currentRaw);

  const updateFieldRaw = (fieldKey: CronFieldKey, nextRaw: string) => {
    const nextParts = { ...rawState.parts, [fieldKey]: nextRaw };
    setExpression(composeCronExpression(nextParts, mode === '6'));
  };

  const handleModeChange = (nextMode: CronMode) => {
    if (nextMode === mode) return;
    setExpression(composeCronExpression(rawState.parts, nextMode === '6'));
  };

  const handlePatternSwitch = (pattern: BuilderPattern) => {
    if (pattern === 'every') {
      updateFieldRaw(activeField, '*');
    } else if (pattern === 'step') {
      const defaultStep =
        activeField === 'minute' || activeField === 'second'
          ? 5
          : activeField === 'hour'
            ? 2
            : 2;
      updateFieldRaw(activeField, `*/${defaultStep}`);
    } else if (pattern === 'range') {
      const start = currentMeta.min;
      const end = Math.min(currentMeta.max, start + (activeField === 'dayOfWeek' ? 4 : 5));
      updateFieldRaw(activeField, `${start}-${end}`);
    } else {
      const currentValues = parsed.ok
        ? parsed.cron.fields[activeField].values.slice(0, 3)
        : [currentMeta.min];
      updateFieldRaw(activeField, currentValues.join(','));
    }
  };

  // 解析当前字段的步长/区间辅助值
  const stepValue = (() => {
    const m = /\/(\d+)$/.exec(currentRaw);
    return m ? Number(m[1]) : 5;
  })();

  const [rangeStart, rangeEnd] = (() => {
    const m = /^(\d+)-(\d+)$/.exec(currentRaw);
    if (m) return [Number(m[1]), Number(m[2])];
    return [currentMeta.min, Math.min(currentMeta.max, currentMeta.min + 4)];
  })();

  const selectedValues = useMemo(() => {
    if (parsed.ok && !parsed.cron.fields[activeField].wildcard) {
      return new Set(parsed.cron.fields[activeField].values);
    }
    return new Set<number>();
  }, [parsed, activeField]);

  const toggleSpecificValue = (val: number) => {
    const next = new Set(selectedValues);
    if (next.has(val)) {
      if (next.size > 1) next.delete(val);
    } else {
      next.add(val);
    }
    const sorted = Array.from(next).sort((a, b) => a - b);
    updateFieldRaw(activeField, sorted.join(','));
  };

  const handleCopyExpression = async () => {
    if (await copyText(expression.trim())) {
      setCopiedExpr(true);
      window.setTimeout(() => setCopiedExpr(false), 1500);
    }
  };

  return (
    <ToolLayout
      toolId="cron-parser"
      title="Cron 表达式解析器"
      description="支持 5 位与带秒 6 位表达式、中文自然语言解读、可视化字段构建与未来 10 次触发精准推演"
      runtime="local"
      category="query"
      icon="CalendarClock"
      layout="split"
      headerActions={
        <Button
          size="sm"
          variant="primary"
          icon={copiedExpr ? <Check size={14} /> : <Copy size={14} />}
          onClick={handleCopyExpression}
        >
          {copiedExpr ? '已复制表达式' : '复制表达式'}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="表达式位数">
          <FluidSegmented
            layoutId="cron-mode"
            ariaLabel="Cron 位数模式"
            options={MODE_OPTIONS}
            value={mode}
            onChange={handleModeChange}
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">
            {mode === '5'
              ? '标准 Unix Crontab：分 · 时 · 日 · 月 · 周'
              : '扩展 6 位调度：秒 · 分 · 时 · 日 · 月 · 周'}
          </p>
        </PanelSection>

        <PanelSection title="常用预设" hint="点击填入">
          <div className="flex flex-col gap-1.5">
            {CRON_PRESETS.map((preset) => {
              const active = expression.trim() === preset.expression;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setExpression(preset.expression)}
                  className={`flex items-center justify-between gap-2 rounded-[var(--radius-control)] border px-3 py-2 text-left transition-natural ${
                    active
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-elevated/60 text-ink-soft hover:border-line-strong hover:text-ink'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[12px] font-medium text-ink">{preset.label}</div>
                    <div className="truncate text-[10.5px] text-ink-faint">{preset.note}</div>
                  </div>
                  <code className="shrink-0 font-mono text-[11px] tabular-nums text-ink-soft">
                    {preset.expression}
                  </code>
                </button>
              );
            })}
          </div>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        {/* 表达式输入与中文自然语言解读 */}
        <section className="surface-card rounded-[var(--radius-card)] p-5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <label htmlFor="cron-expr-input" className="text-[13px] font-semibold text-ink">
              Cron 表达式
            </label>
            <button
              type="button"
              onClick={() => setExpression('0 9 * * 1-5')}
              className="inline-flex items-center gap-1 rounded-[var(--radius-control)] px-2 py-1 text-[11px] text-ink-faint transition-natural hover:bg-elevated hover:text-ink"
            >
              <RotateCcw size={12} /> 重置默认
            </button>
          </div>

          <input
            id="cron-expr-input"
            type="text"
            spellCheck={false}
            autoComplete="off"
            value={expression}
            onChange={(event) => setExpression(event.target.value)}
            placeholder="例如：0 9 * * 1-5 或 */10 * * * * *"
            className="h-12 w-full rounded-[var(--radius-control)] border border-line bg-canvas px-4 font-mono text-lg font-semibold tracking-wider tabular-nums text-ink outline-none transition-natural focus:border-accent"
          />

          {parsed.ok ? (
            <div className="mt-4 rounded-[var(--radius-control)] border border-line bg-elevated px-4 py-3.5">
              <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-ink-faint">
                <CalendarClock size={13} strokeWidth={1.8} />
                中文自然语言解读
              </div>
              <p className="mt-1.5 text-base font-semibold tracking-tight text-ink">
                {parsed.cron.summary}
              </p>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {visibleFields.map((meta) => {
                  const field = parsed.cron.fields[meta.key];
                  const selected = activeField === meta.key;
                  return (
                    <button
                      key={meta.key}
                      type="button"
                      onClick={() => setActiveField(meta.key)}
                      className={`rounded-[var(--radius-control)] border px-2.5 py-2 text-left transition-natural ${
                        selected
                          ? 'border-accent bg-surface shadow-[var(--rim-light)]'
                          : 'border-line bg-surface/60 hover:border-line-strong'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px] text-ink-faint">
                        <span>{meta.label}</span>
                        <span className="font-mono text-ink">{field.raw}</span>
                      </div>
                      <div className="mt-1 truncate text-[11px] text-ink-soft">
                        {field.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div
              role="alert"
              className="mt-3 rounded-[var(--radius-control)] border border-accent bg-accent-soft px-3.5 py-2.5 text-[12px] leading-relaxed text-ink"
            >
              <span className="font-semibold">解析失败：</span>
              {parsed.error}
            </div>
          )}
        </section>

        {/* 可视化字段快速构建器 */}
        <section className="surface-card rounded-[var(--radius-card)] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">
              可视化字段构建 · 当前编辑「{currentMeta.label}」
            </h2>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">
              范围 {currentMeta.min}–{currentMeta.max}
            </span>
          </div>

          <div className="flex flex-col gap-3">
            <FluidSegmented
              layoutId="cron-builder-field"
              ariaLabel="选择构建字段"
              options={visibleFields.map((f) => ({ value: f.key, label: f.label }))}
              value={activeField}
              onChange={(key) => setActiveField(key)}
              compact
            />

            <FluidSegmented
              layoutId="cron-builder-pattern"
              ariaLabel="字段匹配规则"
              options={PATTERN_OPTIONS}
              value={currentPattern}
              onChange={handlePatternSwitch}
              compact
            />

            {currentPattern === 'every' && (
              <p className="rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2.5 text-[12px] text-ink-soft">
                当前字段使用通配符 <code className="font-mono text-ink">*</code>，表示在每个合法「
                {currentMeta.label}」均匹配。
              </p>
            )}

            {currentPattern === 'step' && (
              <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-control)] border border-line bg-elevated px-3.5 py-3 text-[13px] text-ink-soft">
                <span>每隔</span>
                <input
                  type="number"
                  aria-label="步长间隔"
                  min={1}
                  max={currentMeta.max - currentMeta.min + 1}
                  value={stepValue}
                  onChange={(event) => {
                    const num = Math.max(
                      1,
                      Math.min(
                        currentMeta.max - currentMeta.min + 1,
                        Math.floor(Number(event.target.value) || 1),
                      ),
                    );
                    updateFieldRaw(activeField, `*/${num}`);
                  }}
                  className="h-8 w-20 rounded-[var(--radius-control)] border border-line bg-surface px-2.5 font-mono text-sm tabular-nums text-ink outline-none focus:border-accent"
                />
                <span>{currentMeta.unit}触发一次</span>
              </div>
            )}

            {currentPattern === 'range' && (
              <div className="flex flex-wrap items-center gap-3 rounded-[var(--radius-control)] border border-line bg-elevated px-3.5 py-3 text-[13px] text-ink-soft">
                <span>从</span>
                <input
                  type="number"
                  aria-label="区间起始"
                  min={currentMeta.min}
                  max={currentMeta.max}
                  value={rangeStart}
                  onChange={(event) => {
                    const nextStart = Math.max(
                      currentMeta.min,
                      Math.min(currentMeta.max, Math.floor(Number(event.target.value) || 0)),
                    );
                    const nextEnd = Math.max(nextStart, rangeEnd);
                    updateFieldRaw(activeField, `${nextStart}-${nextEnd}`);
                  }}
                  className="h-8 w-20 rounded-[var(--radius-control)] border border-line bg-surface px-2.5 font-mono text-sm tabular-nums text-ink outline-none focus:border-accent"
                />
                <span>至</span>
                <input
                  type="number"
                  aria-label="区间结束"
                  min={currentMeta.min}
                  max={currentMeta.max}
                  value={rangeEnd}
                  onChange={(event) => {
                    const nextEnd = Math.max(
                      currentMeta.min,
                      Math.min(currentMeta.max, Math.floor(Number(event.target.value) || 0)),
                    );
                    const nextStart = Math.min(rangeStart, nextEnd);
                    updateFieldRaw(activeField, `${nextStart}-${nextEnd}`);
                  }}
                  className="h-8 w-20 rounded-[var(--radius-control)] border border-line bg-surface px-2.5 font-mono text-sm tabular-nums text-ink outline-none focus:border-accent"
                />
                <span>{currentMeta.unit}</span>
              </div>
            )}

            {currentPattern === 'specific' && (
              <div className="flex flex-wrap gap-1.5 rounded-[var(--radius-control)] border border-line bg-elevated p-3">
                {Array.from(
                  { length: currentMeta.max - currentMeta.min + 1 },
                  (_, idx) => currentMeta.min + idx,
                ).map((val) => {
                  const active = selectedValues.has(val);
                  const text = currentMeta.names ? currentMeta.names[val] : String(val).padStart(2, '0');
                  return (
                    <button
                      key={val}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleSpecificValue(val)}
                      className={`min-w-9 rounded-[var(--radius-control)] border px-2 py-1 font-mono text-[11px] tabular-nums transition-natural ${
                        active
                          ? 'border-accent bg-accent text-accent-ink'
                          : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink'
                      }`}
                    >
                      {text}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 未来 10 次触发推演 */}
        <section className="surface-card rounded-[var(--radius-card)] p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
              <Clock size={14} strokeWidth={1.8} />
              未来 10 次触发时间
            </h2>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">
              基准时间：{formatRunDate(now)}
            </span>
          </div>

          {!parsed.ok ? (
            <p className="py-6 text-center text-[12px] text-ink-faint">
              修正上方 Cron 表达式语法后自动推演触发时间
            </p>
          ) : nextRuns.length === 0 ? (
            <p className="rounded-[var(--radius-control)] border border-line bg-elevated px-4 py-6 text-center text-[12px] text-ink-soft">
              未来 20 年内没有符合条件的日期（例如 2 月不存在 30 或 31 日）。
            </p>
          ) : (
            <ol className="divide-y divide-line overflow-hidden rounded-[var(--radius-control)] border border-line">
              {nextRuns.map((run, idx) => (
                <li
                  key={run.getTime()}
                  className="flex flex-wrap items-center justify-between gap-2 bg-surface px-3.5 py-2.5 text-[12.5px] transition-natural hover:bg-elevated/60"
                >
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-elevated font-mono text-[10px] font-semibold tabular-nums text-ink-faint">
                      {idx + 1}
                    </span>
                    <span className="font-mono tabular-nums text-ink">{formatRunDate(run)}</span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-ink-soft">
                    {formatCountdown(run, now)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </ToolLayout>
  );
}
