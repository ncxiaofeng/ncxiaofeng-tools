import { ArrowLeftRight, CalendarRange, Check, Copy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { copyText } from '../../shared/utils/clipboard';
import { addDaysToKey as addCalendarDays, isValidDateKey, todayKey } from '../../shared/utils/dateKey';
import {
  addDaysToKey,
  addWorkdaysToKey,
  daysBetweenKeys,
  formatLocalDateTime,
  isoToMs,
  msToIso,
  msToUnixSeconds,
  parseLocalDateTime,
  parseTimestampInput,
  toLocalInputValue,
  weekdayIndexForKey,
  weeksBetweenKeys,
  workdaysBetweenKeys,
} from './engine/dateDiff';

const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const;

function weekdayLabel(key: string): string {
  return WEEKDAY_LABELS[weekdayIndexForKey(key)] ?? '';
}

interface TimestampFields {
  ms: number;
  unixSeconds: string;
  unixMs: string;
  iso: string;
  local: string;
}

function fieldsFromMs(ms: number): TimestampFields {
  return {
    ms,
    unixSeconds: String(msToUnixSeconds(ms)),
    unixMs: String(ms),
    iso: msToIso(ms),
    local: toLocalInputValue(ms),
  };
}

function ResultCard({
  label,
  value,
  unit,
  sub,
}: {
  label: string;
  value: string;
  unit?: string;
  sub?: string;
}) {
  return (
    <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 p-3">
      <p className="text-[11px] text-ink-faint">{label}</p>
      <p className="mt-1 font-mono text-[20px] font-semibold tabular-nums text-ink">
        {value}
        {unit && <span className="ml-1 text-[11px] font-normal text-ink-faint">{unit}</span>}
      </p>
      {sub && <p className="mt-0.5 text-[10px] leading-relaxed text-ink-faint">{sub}</p>}
    </div>
  );
}

export default function DateDiff() {
  const [fromDate, setFromDate] = useState(() => todayKey());
  const [toDate, setToDate] = useState(() => addCalendarDays(todayKey(), 30));
  const [baseDate, setBaseDate] = useState(() => todayKey());
  const [offsetDays, setOffsetDays] = useState(10);
  const [offsetWorkdays, setOffsetWorkdays] = useState(5);
  const [fields, setFields] = useState<TimestampFields>(() => fieldsFromMs(Date.now()));
  const [timestampError, setTimestampError] = useState('');
  const [copied, setCopied] = useState('');

  const diff = useMemo(() => {
    const valid = isValidDateKey(fromDate) && isValidDateKey(toDate);
    if (!valid) return null;
    const signedDays = daysBetweenKeys(fromDate, toDate);
    const signedWeeks = weeksBetweenKeys(fromDate, toDate);
    const signedWorkdays = workdaysBetweenKeys(fromDate, toDate);
    if (!Number.isFinite(signedDays) || !Number.isFinite(signedWorkdays)) return null;
    const totalDays = Math.abs(signedDays);
    return {
      valid: true,
      forward: signedDays >= 0,
      same: signedDays === 0,
      totalDays,
      weeks: Math.abs(signedWeeks),
      weekDays: Math.floor(totalDays / 7),
      remainderDays: totalDays % 7,
      workdays: Math.abs(signedWorkdays),
    };
  }, [fromDate, toDate]);

  const dayShift = useMemo(() => {
    if (!isValidDateKey(baseDate)) return null;
    const target = addDaysToKey(baseDate, offsetDays);
    return { target, weekday: weekdayLabel(target) };
  }, [baseDate, offsetDays]);

  const workdayShift = useMemo(() => {
    if (!isValidDateKey(baseDate)) return null;
    const target = addWorkdaysToKey(baseDate, offsetWorkdays);
    return { target, weekday: weekdayLabel(target) };
  }, [baseDate, offsetWorkdays]);

  const changeUnixSeconds = (value: string) => {
    const parsed = parseTimestampInput(value, 's');
    if (parsed === null) {
      setFields((current) => ({ ...current, unixSeconds: value }));
      setTimestampError('输入不是有效的 Unix 秒时间戳。');
      return;
    }
    setTimestampError('');
    setFields({ ...fieldsFromMs(parsed), unixSeconds: value });
  };

  const changeUnixMs = (value: string) => {
    const parsed = parseTimestampInput(value, 'ms');
    if (parsed === null) {
      setFields((current) => ({ ...current, unixMs: value }));
      setTimestampError('输入不是有效的 Unix 毫秒时间戳。');
      return;
    }
    setTimestampError('');
    setFields({ ...fieldsFromMs(parsed), unixMs: value });
  };

  const changeIso = (value: string) => {
    const parsed = isoToMs(value);
    if (parsed === null) {
      setFields((current) => ({ ...current, iso: value }));
      setTimestampError('输入不是有效的 ISO-8601 时间（例如 2024-02-29T00:00:00Z）。');
      return;
    }
    setTimestampError('');
    setFields({ ...fieldsFromMs(parsed), iso: value });
  };

  const changeLocal = (value: string) => {
    const parsed = parseLocalDateTime(value);
    if (parsed === null) {
      setFields((current) => ({ ...current, local: value }));
      setTimestampError('输入不是有效的本地日期时间。');
      return;
    }
    setTimestampError('');
    setFields({ ...fieldsFromMs(parsed), local: value });
  };

  const useNow = () => {
    setFields(fieldsFromMs(Date.now()));
    setTimestampError('');
  };

  const handleCopy = async (key: string, text: string) => {
    const ok = await copyText(text);
    if (!ok) return;
    setCopied(key);
    window.setTimeout(() => setCopied((current) => (current === key ? '' : current)), 1500);
  };

  const swapDates = () => {
    setFromDate(toDate);
    setToDate(fromDate);
  };

  return (
    <ToolLayout
      toolId="date-diff"
      title="日期间隔与时间戳转换"
      description="两日期相隔总天数 / 周数 / 工作日（排除周六日）、日期加减 N 天与工作日推算，Unix 秒 / 毫秒与 ISO-8601 / 本地时间双向转换"
      runtime="local"
      category="calc"
      icon="CalendarRange"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="日期间隔" hint="纯日期">
          <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
            开始日期
            <input
              type="date"
              value={fromDate}
              aria-label="开始日期"
              onChange={(event) => setFromDate(event.target.value)}
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 font-mono text-[12px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
            />
          </label>
          <div className="flex justify-center">
            <button
              type="button"
              onClick={swapDates}
              aria-label="交换开始与结束日期"
              className="inline-flex h-7 items-center gap-1 rounded-[var(--radius-pill)] border border-line bg-surface px-2 text-[10px] text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
            >
              <ArrowLeftRight size={12} strokeWidth={1.8} />
              交换
            </button>
          </div>
          <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
            结束日期
            <input
              type="date"
              value={toDate}
              aria-label="结束日期"
              onChange={(event) => setToDate(event.target.value)}
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 font-mono text-[12px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
            />
          </label>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            纯日期运算统一使用 UTC 午夜毫秒差，不受本地时区与夏令时影响。
          </p>
        </PanelSection>

        <PanelSection title="日期推算" hint="加减">
          <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
            基准日期
            <input
              type="date"
              value={baseDate}
              aria-label="基准日期"
              onChange={(event) => setBaseDate(event.target.value)}
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 font-mono text-[12px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-[11px] text-ink-faint">
            <span>加减天数</span>
            <span className="flex items-center gap-1.5">
              <input
                type="number"
                step={1}
                value={offsetDays}
                aria-label="加减天数"
                onChange={(event) => setOffsetDays(Math.round(Number(event.target.value) || 0))}
                className="h-8 w-24 rounded-[var(--radius-control)] border border-line bg-elevated px-2 text-right font-mono text-[12px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
              />
              <span className="w-6 text-ink-faint">天</span>
            </span>
          </label>
          <label className="flex items-center justify-between gap-2 text-[11px] text-ink-faint">
            <span>加减工作日</span>
            <span className="flex items-center gap-1.5">
              <input
                type="number"
                step={1}
                value={offsetWorkdays}
                aria-label="加减工作日"
                onChange={(event) => setOffsetWorkdays(Math.round(Number(event.target.value) || 0))}
                className="h-8 w-24 rounded-[var(--radius-control)] border border-line bg-elevated px-2 text-right font-mono text-[12px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
              />
              <span className="w-6 text-ink-faint">天</span>
            </span>
          </label>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            工作日仅排除周六、周日，不包含法定节假日与调休。
          </p>
        </PanelSection>

        <PanelSection title="时间戳互转" hint="秒 / 毫秒">
          <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
            Unix 秒
            <input
              value={fields.unixSeconds}
              aria-label="Unix 秒时间戳"
              inputMode="decimal"
              onChange={(event) => changeUnixSeconds(event.target.value)}
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 font-mono text-[12px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
            Unix 毫秒
            <input
              value={fields.unixMs}
              aria-label="Unix 毫秒时间戳"
              inputMode="numeric"
              onChange={(event) => changeUnixMs(event.target.value)}
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 font-mono text-[12px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
            ISO-8601
            <input
              value={fields.iso}
              aria-label="ISO-8601 时间"
              onChange={(event) => changeIso(event.target.value)}
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 font-mono text-[12px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
            本地日期时间
            <input
              type="datetime-local"
              step={1}
              value={fields.local}
              aria-label="本地日期时间"
              onChange={(event) => changeLocal(event.target.value)}
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 font-mono text-[12px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
            />
          </label>
          {timestampError && (
            <p role="alert" className="text-[11px] leading-relaxed text-accent">
              {timestampError}
            </p>
          )}
          <Button size="sm" onClick={useNow}>
            使用当前时间
          </Button>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <PanelSection title="间隔结果" hint={diff ? (diff.same ? '同一天' : diff.forward ? '向前' : '反向') : '待输入'}>
          {diff ? (
            <>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <ResultCard label="相隔总天数" value={diff.totalDays.toLocaleString('zh-CN')} unit="天" />
                <ResultCard
                  label="相隔周数"
                  value={diff.weeks.toFixed(2)}
                  unit="周"
                  sub={`${diff.weekDays} 周 ${diff.remainderDays} 天`}
                />
                <ResultCard label="相隔工作日" value={diff.workdays.toLocaleString('zh-CN')} unit="天" sub="排除周六日" />
              </div>
              <p className="text-[11px] leading-relaxed text-ink-faint">
                {diff.same
                  ? '两个日期为同一天，间隔为 0。'
                  : diff.forward
                    ? '结束日期晚于开始日期。工作日按「不含起始日、含结束日」统计。'
                    : '结束日期早于开始日期，以上显示为间隔绝对值；工作日按反向区间统计。'}
              </p>
            </>
          ) : (
            <p role="alert" className="text-[12px] leading-relaxed text-accent">
              请选择两个有效的日期。
            </p>
          )}
        </PanelSection>

        <PanelSection title="推算结果" hint="UTC 日历">
          {dayShift && workdayShift ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <ResultCard
                label={`基准日期 ${offsetDays >= 0 ? '+' : ''}${offsetDays} 天`}
                value={dayShift.target}
                unit={dayShift.weekday}
                sub="自然日加减（跨闰年 / 跨月精确）"
              />
              <ResultCard
                label={`基准日期 ${offsetWorkdays >= 0 ? '+' : ''}${offsetWorkdays} 个工作日`}
                value={workdayShift.target}
                unit={workdayShift.weekday}
                sub="跳过周六与周日"
              />
            </div>
          ) : (
            <p role="alert" className="text-[12px] leading-relaxed text-accent">
              请选择有效的基准日期。
            </p>
          )}
        </PanelSection>

        <PanelSection title="时间转换结果" hint="双向">
          <dl className="flex flex-col divide-y divide-[var(--border-subtle)] rounded-[var(--radius-control)] border border-line">
            {[
              { key: 'iso', label: 'ISO-8601', value: fields.iso },
              { key: 'local', label: '本地时间', value: formatLocalDateTime(fields.ms) },
              { key: 'seconds', label: 'Unix 秒', value: fields.unixSeconds },
              { key: 'ms', label: 'Unix 毫秒', value: fields.unixMs },
            ].map((row) => (
              <div key={row.key} className="flex items-center gap-3 px-3 py-2">
                <dt className="w-20 shrink-0 text-[11px] text-ink-faint">{row.label}</dt>
                <dd className="min-w-0 flex-1 break-all font-mono text-[12px] tabular-nums text-ink">
                  {row.value}
                </dd>
                <button
                  type="button"
                  aria-label={`复制 ${row.label}`}
                  onClick={() => handleCopy(row.key, row.value)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-faint transition-natural hover:bg-elevated hover:text-ink"
                >
                  {copied === row.key ? (
                    <Check size={14} strokeWidth={2} className="text-accent" />
                  ) : (
                    <Copy size={14} strokeWidth={1.8} />
                  )}
                </button>
              </div>
            ))}
          </dl>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            任意字段修改都会即时联动其余字段；本地时间按当前设备时区解释，ISO-8601 以 Z 或时区偏移为准。
          </p>
        </PanelSection>

        <p className="flex items-center gap-1.5 text-[10px] leading-relaxed text-ink-faint">
          <CalendarRange size={13} strokeWidth={1.7} />
          全部计算在浏览器本地完成。
        </p>
      </div>
    </ToolLayout>
  );
}
