import { BedDouble, MoonStar, Pause, Play, RotateCcw, Sunrise, Wind } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { usePersistentState } from '../../shared/hooks/usePersistentState';
import { Badge } from '../../shared/ui/Badge';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import {
  BREATHING_PATTERN_MAP,
  BREATHING_PATTERNS,
  DEFAULT_SLEEP_SETTINGS,
  MAX_FALL_ASLEEP_MINUTES,
  MIN_FALL_ASLEEP_MINUTES,
  SLEEP_CYCLE_STORAGE_KEY,
  breathingStateAt,
  formatHHMM,
  isValidTimeString,
  nextOccurrenceOfTime,
  recommendBedTimes,
  recommendWakeTimes,
  relativeDayLabel,
  sanitizeSleepSettings,
  sleepDurationLabel,
  type BreathingPatternId,
  type SleepSettings,
  type SleepView,
} from './engine/sleep';

const FALLBACK: SleepSettings = DEFAULT_SLEEP_SETTINGS;

const VIEW_OPTIONS: readonly { value: SleepView; label: string }[] = [
  { value: 'wake', label: '现在睡 → 几点醒' },
  { value: 'bed', label: '几点起 → 几点睡' },
];

const PATTERN_OPTIONS = BREATHING_PATTERNS.map((pattern) => ({
  value: pattern.id,
  label: pattern.name,
}));

export default function SleepCycle() {
  const [settings, setSettings] = usePersistentState<SleepSettings>(
    SLEEP_CYCLE_STORAGE_KEY,
    FALLBACK,
    sanitizeSleepSettings,
  );
  const [now, setNow] = useState(() => new Date());
  const [breathElapsed, setBreathElapsed] = useState(0);
  const [breathing, setBreathing] = useState(false);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!breathing) return undefined;
    const interval = window.setInterval(() => {
      setBreathElapsed((elapsed) => elapsed + 0.1);
    }, 100);
    return () => window.clearInterval(interval);
  }, [breathing]);

  const pattern = BREATHING_PATTERN_MAP[settings.pattern] ?? BREATHING_PATTERN_MAP['478'];
  const breathState = breathingStateAt(breathElapsed, pattern);

  const wakePlan = useMemo(
    () => recommendWakeTimes(now, settings.fallAsleepMinutes),
    [now, settings.fallAsleepMinutes],
  );
  const wakeAt = useMemo(
    () => nextOccurrenceOfTime(settings.wakeTime, now),
    [now, settings.wakeTime],
  );
  const bedPlan = useMemo(
    () => recommendBedTimes(wakeAt, settings.fallAsleepMinutes),
    [wakeAt, settings.fallAsleepMinutes],
  );
  const recommendations = settings.view === 'wake' ? wakePlan.recommendations : bedPlan.recommendations;

  const setView = (view: SleepView) => setSettings({ ...settings, view });
  const changePattern = (nextPattern: BreathingPatternId) => {
    setSettings({ ...settings, pattern: nextPattern });
    setBreathing(false);
    setBreathElapsed(0);
  };

  const breathCircleScale =
    breathing || breathElapsed > 0 ? breathState.phase.scale : 0.72;

  return (
    <ToolLayout
      toolId="sleep-cycle"
      title="睡眠周期与呼吸训练"
      description="90 分钟睡眠周期与可调入睡耗时：现在睡几点醒 / 几点起几点睡双向推算，并内置 4-7-8 与 Box Breathing 呼吸引导"
      runtime="local"
      category="daily"
      icon="MoonStar"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="睡眠计划" hint={`${settings.fallAsleepMinutes} 分钟入睡`}>
          <FluidSegmented
            layoutId="sleep-cycle-view"
            ariaLabel="睡眠推算方向"
            options={VIEW_OPTIONS}
            value={settings.view}
            onChange={setView}
            compact
          />
          <Slider
            label="入睡耗时（分钟）"
            min={MIN_FALL_ASLEEP_MINUTES}
            max={MAX_FALL_ASLEEP_MINUTES}
            step={1}
            value={settings.fallAsleepMinutes}
            onChange={(fallAsleepMinutes) =>
              setSettings({ ...settings, fallAsleepMinutes })
            }
          />
          {settings.view === 'bed' && (
            <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
              起床时间
              <input
                type="time"
                value={settings.wakeTime}
                onChange={(event) => {
                  if (isValidTimeString(event.target.value)) {
                    setSettings({ ...settings, wakeTime: event.target.value });
                  }
                }}
                className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 font-mono text-[13px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
              />
            </label>
          )}
          <p className="text-[11px] leading-relaxed text-ink-faint">
            每个睡眠周期按 90 分钟计算；入睡耗时是你从躺下到真正睡着的时间，会叠加到「现在睡」和「几点睡」的推荐里。
          </p>
        </PanelSection>

        <PanelSection title="呼吸训练" hint={pattern.name}>
          <FluidSegmented
            layoutId="sleep-cycle-breath"
            ariaLabel="呼吸训练法"
            options={PATTERN_OPTIONS}
            value={settings.pattern}
            onChange={(next: BreathingPatternId) => changePattern(next)}
            compact
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">{pattern.description}</p>
          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-faint">
            <Wind size={13} strokeWidth={1.8} className="mt-0.5 shrink-0" />
            找一个舒服的姿势，跟随圆圈的缩放节奏呼吸；每次循环结束后自动重复，可随时暂停。
          </p>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <section className="surface-card rounded-[var(--radius-card)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {settings.view === 'wake' ? (
                <MoonStar size={16} strokeWidth={1.8} className="text-ink-faint" />
              ) : (
                <Sunrise size={16} strokeWidth={1.8} className="text-ink-faint" />
              )}
              <h2 className="text-[13px] font-semibold text-ink">
                {settings.view === 'wake' ? '现在睡，几点醒' : '几点起，应该几点睡'}
              </h2>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">
              现在 {formatHHMM(now)}
            </span>
          </div>

          <p className="mt-2 text-[12px] leading-relaxed text-ink-soft">
            {settings.view === 'wake' ? (
              <>
                现在开始准备入睡，计 {settings.fallAsleepMinutes} 分钟入睡耗时，约{' '}
                <span className="font-mono font-semibold tabular-nums text-ink">
                  {formatHHMM(wakePlan.sleepAt)}
                </span>{' '}
                睡着。以下按 4 / 5 / 6 个完整睡眠周期推算醒来时间。
              </>
            ) : (
              <>
                目标起床时间{' '}
                <span className="font-mono font-semibold tabular-nums text-ink">
                  {formatHHMM(wakeAt)}
                </span>
                （{relativeDayLabel(wakeAt, now)}）。往前推 4 / 5 / 6 个周期，并预留{' '}
                {settings.fallAsleepMinutes} 分钟入睡时间。
              </>
            )}
          </p>

          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            {recommendations.map((item) => {
              const dayLabel = relativeDayLabel(item.time, now);
              const isPast = settings.view === 'bed' && item.time.getTime() < now.getTime();
              return (
                <div
                  key={item.cycles}
                  className={`rounded-[var(--radius-control)] border p-3 transition-natural ${
                    item.isBest ? 'border-accent/60 bg-accent-soft' : 'border-line bg-elevated'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="flex items-center gap-1 text-[10px] text-ink-faint">
                      {settings.view === 'wake' ? (
                        <BedDouble size={12} strokeWidth={1.8} />
                      ) : (
                        <MoonStar size={12} strokeWidth={1.8} />
                      )}
                      {item.cycles} 个周期
                    </span>
                    {item.isBest && <Badge tone="accent">推荐</Badge>}
                  </div>
                  <p className="mt-2 font-mono text-[30px] font-semibold leading-none tabular-nums tracking-tight text-ink">
                    {formatHHMM(item.time)}
                  </p>
                  <p className="mt-1.5 text-[11px] text-ink-soft">
                    {dayLabel} · 睡眠 {sleepDurationLabel(item.sleepDurationMinutes)}
                    {isPast && <span className="ml-1 text-accent">· 已错过</span>}
                  </p>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-ink-faint">
            推荐 5 个周期（约 7.5 小时睡眠）为多数成年人的平衡方案；4 周期适合时间紧张时，6 周期适合需要充分休息时。以上为通用参考，不构成医疗建议。
          </p>
        </section>

        <section className="surface-card rounded-[var(--radius-card)] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Wind size={16} strokeWidth={1.8} className="text-ink-faint" />
              <h2 className="text-[13px] font-semibold text-ink">引导呼吸</h2>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">
              {pattern.name} · 第 {breathState.cycle} 轮
            </span>
          </div>

          <div className="mt-4 flex flex-col items-center">
            <div className="relative flex h-[210px] w-[210px] items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute h-[120px] w-[120px] rounded-full border border-accent/40 bg-accent-soft"
                style={{
                  transform: `scale(${breathCircleScale})`,
                  transitionProperty: 'transform',
                  transitionDuration: `${breathState.phase.seconds}s`,
                  transitionTimingFunction: 'ease-in-out',
                }}
              />
              <div className="relative z-10 text-center">
                <p className="text-[17px] font-semibold tracking-wide text-ink">
                  {breathState.phase.label}
                </p>
                <p className="mt-1 font-mono text-[34px] font-semibold leading-none tabular-nums text-ink">
                  {breathState.remainingSeconds}
                </p>
                <p className="mt-1 text-[10px] text-ink-faint">秒</p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <Button
                variant="primary"
                icon={breathing ? <Pause size={15} /> : <Play size={15} />}
                onClick={() => setBreathing((value) => !value)}
              >
                {breathing ? '暂停' : '开始呼吸'}
              </Button>
              <Button
                icon={<RotateCcw size={14} />}
                onClick={() => {
                  setBreathing(false);
                  setBreathElapsed(0);
                }}
              >
                重置
              </Button>
            </div>

            <div className="mt-3 flex w-full max-w-[360px] flex-wrap justify-center gap-1.5">
              {pattern.phases.map((phase, index) => (
                <span
                  key={`${phase.label}-${index}`}
                  className={`rounded-[var(--radius-pill)] border px-2 py-0.5 text-[10px] transition-natural ${
                    index === breathState.phaseIndex
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-elevated text-ink-faint'
                  }`}
                >
                  {phase.label} {phase.seconds}s
                </span>
              ))}
            </div>
            <p className="mt-3 text-center text-[10px] leading-relaxed text-ink-faint">
              呼吸节奏会按阶段自动切换；圆圈缩放表示吸气扩张、呼气回收。设置自动保存在本机。
            </p>
          </div>
        </section>
      </div>
    </ToolLayout>
  );
}
