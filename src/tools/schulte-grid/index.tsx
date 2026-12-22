import { RotateCcw, Timer } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import {
  REACTION_ROUNDS,
  betterTime,
  generateSchulteGrid,
  judgeReactionClick,
  nextTarget,
  reactionStats,
  type SchulteSize,
} from './engine/schulte';

type Mode = 'schulte' | 'reaction';
type ReactionPhase = 'idle' | 'waiting' | 'ready' | 'early' | 'result' | 'done';

const SCHULTE_BEST_KEY = 'fengtools-schulte-best';
const REACTION_BEST_KEY = 'fengtools-reaction-best';

function readBestTimes(): Partial<Record<SchulteSize, number>> {
  try {
    const raw = window.localStorage.getItem(SCHULTE_BEST_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const result: Partial<Record<SchulteSize, number>> = {};
    for (const size of [3, 4, 5] as const) {
      const value = Number(parsed[String(size)]);
      if (Number.isFinite(value) && value > 0) result[size] = value;
    }
    return result;
  } catch {
    return {};
  }
}

function writeBestTimes(value: Partial<Record<SchulteSize, number>>): void {
  try {
    window.localStorage.setItem(SCHULTE_BEST_KEY, JSON.stringify(value));
  } catch {
    // 忽略本地存储失败
  }
}

function readReactionBest(): number | null {
  try {
    const raw = window.localStorage.getItem(REACTION_BEST_KEY);
    const value = raw === null ? Number.NaN : Number(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function writeReactionBest(value: number | null): void {
  try {
    if (value === null) window.localStorage.removeItem(REACTION_BEST_KEY);
    else window.localStorage.setItem(REACTION_BEST_KEY, String(value));
  } catch {
    // 忽略本地存储失败
  }
}

function formatDuration(ms: number): string {
  if (!Number.isFinite(ms)) return '—';
  if (ms < 60_000) return `${(ms / 1000).toFixed(2)} s`;
  const minutes = Math.floor(ms / 60_000);
  const seconds = ((ms % 60_000) / 1000).toFixed(1);
  return `${minutes} 分 ${seconds} 秒`;
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms)) return '—';
  return ms >= 1000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.round(ms)} ms`;
}

/** WP-6：舒尔特方格与视觉反应速度测试。 */
export default function SchulteGrid() {
  const [mode, setMode] = useState<Mode>('schulte');
  const [size, setSize] = useState<SchulteSize>(3);
  const [grid, setGrid] = useState<number[]>(() => generateSchulteGrid(3));
  const [target, setTarget] = useState(1);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [bestTimes, setBestTimes] = useState<Partial<Record<SchulteSize, number>>>(() => readBestTimes());
  const startRef = useRef<number | null>(null);

  const [phase, setPhase] = useState<ReactionPhase>('idle');
  const [times, setTimes] = useState<number[]>([]);
  const [reactionBest, setReactionBest] = useState<number | null>(() => readReactionBest());
  const timeoutRef = useRef<number | null>(null);
  const readyAtRef = useRef<number | null>(null);

  const total = size * size;

  useEffect(() => {
    writeBestTimes(bestTimes);
  }, [bestTimes]);

  useEffect(() => {
    writeReactionBest(reactionBest);
  }, [reactionBest]);

  useEffect(() => {
    if (!running) return undefined;
    const interval = window.setInterval(() => {
      if (startRef.current !== null) setElapsed(performance.now() - startRef.current);
    }, 50);
    return () => window.clearInterval(interval);
  }, [running]);

  useEffect(
    () => () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    },
    [],
  );

  const clearReactionTimeout = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  };

  const startSchulte = (nextSize: SchulteSize) => {
    setSize(nextSize);
    setGrid(generateSchulteGrid(nextSize));
    setTarget(1);
    setRunning(false);
    setElapsed(0);
    setCompleted(false);
    startRef.current = null;
  };

  const clickSchulteCell = (value: number) => {
    if (completed || value !== target) return;
    const now = performance.now();
    if (startRef.current === null) {
      startRef.current = now;
      setRunning(true);
    }
    if (value === total) {
      const finalElapsed = now - startRef.current;
      setElapsed(finalElapsed);
      setRunning(false);
      setCompleted(true);
      setBestTimes((previous) => ({
        ...previous,
        [size]: betterTime(previous[size] ?? null, finalElapsed),
      }));
      return;
    }
    setTarget(nextTarget(target, total) ?? target);
  };

  const startReactionRound = () => {
    clearReactionTimeout();
    setPhase('waiting');
    readyAtRef.current = null;
    const delay = 1500 + Math.random() * 2500;
    timeoutRef.current = window.setTimeout(() => {
      readyAtRef.current = performance.now();
      setPhase('ready');
      timeoutRef.current = null;
    }, delay);
  };

  const clickReactionTarget = () => {
    if (phase === 'waiting') {
      clearReactionTimeout();
      setPhase('early');
      return;
    }
    if (phase === 'ready') {
      const result = judgeReactionClick('ready', performance.now(), readyAtRef.current ?? performance.now());
      if (result.early || result.elapsedMs === undefined) return;
      const nextTimes = [...times, result.elapsedMs];
      setTimes(nextTimes);
      const stats = reactionStats(nextTimes);
      if (nextTimes.length >= REACTION_ROUNDS) {
        setPhase('done');
        setReactionBest((previous) =>
          previous === null ? stats.average : Math.min(previous, stats.average),
        );
      } else {
        setPhase('result');
      }
      return;
    }
    if (phase === 'done') {
      setTimes([]);
      startReactionRound();
      return;
    }
    startReactionRound();
  };

  const resetReaction = () => {
    clearReactionTimeout();
    setTimes([]);
    setPhase('idle');
    readyAtRef.current = null;
  };

  const changeMode = (nextMode: Mode) => {
    clearReactionTimeout();
    setMode(nextMode);
    if (nextMode === 'reaction') setPhase('idle');
  };

  const stats = useMemo(() => reactionStats(times), [times]);
  const reactionLabel =
    phase === 'idle'
      ? '点击开始反应测试'
      : phase === 'waiting'
        ? '等待信号…（别抢跑）'
        : phase === 'ready'
          ? '点击！'
          : phase === 'early'
            ? '抢跑！点击重试'
            : phase === 'result'
              ? `第 ${times.length} 轮 ${formatMs(times[times.length - 1] ?? 0)}，点击下一轮`
              : '5 轮完成，点击再测一次';

  const reactionTone =
    phase === 'ready'
      ? 'bg-accent text-accent-ink'
      : phase === 'waiting'
        ? 'bg-elevated text-ink-soft'
        : phase === 'early'
          ? 'bg-accent-soft text-accent'
          : 'bg-surface text-ink';

  return (
    <ToolLayout
      toolId="schulte-grid"
      title="舒尔特方格与反应速度测试"
      description="3×3 / 4×4 / 5×5 舒尔特专注力训练计时，以及防抢跑 5 轮视觉反应速度测试与本地最佳记录"
      runtime="local"
      category="learn"
      icon="Timer"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="训练模式">
          <FluidSegmented
            layoutId="schulte-mode"
            ariaLabel="训练模式"
            options={[
              { value: 'schulte', label: '舒尔特方格' },
              { value: 'reaction', label: '反应速度' },
            ]}
            value={mode}
            onChange={changeMode}
          />
        </PanelSection>

        {mode === 'schulte' ? (
          <>
            <PanelSection title="方格尺寸">
              <FluidSegmented
                layoutId="schulte-size"
                ariaLabel="方格尺寸"
                options={[
                  { value: '3', label: '3×3' },
                  { value: '4', label: '4×4' },
                  { value: '5', label: '5×5' },
                ]}
                value={String(size) as '3' | '4' | '5'}
                onChange={(value) => startSchulte(Number(value) as SchulteSize)}
                compact
              />
              <p className="text-[11px] leading-relaxed text-ink-faint">
                按 1 → {total} 的顺序依次点击数字。计时从点击第一个数字开始，全部点完自动停止。
              </p>
            </PanelSection>
            <PanelSection title="本地最佳记录">
              <div className="grid grid-cols-3 gap-2">
                {([3, 4, 5] as const).map((item) => (
                  <div
                    key={item}
                    className={`rounded-[var(--radius-control)] border p-2.5 ${
                      item === size ? 'border-accent bg-accent-soft' : 'border-line bg-elevated'
                    }`}
                  >
                    <p className="text-[10px] text-ink-faint">{item}×{item}</p>
                    <p className="mt-0.5 font-mono text-[12px] tabular-nums text-ink">
                      {bestTimes[item] ? formatDuration(bestTimes[item]!) : '—'}
                    </p>
                  </div>
                ))}
              </div>
            </PanelSection>
            <PanelSection title="当前训练">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
                  <p className="text-[10px] text-ink-faint">用时</p>
                  <p className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-ink">
                    {formatDuration(elapsed)}
                  </p>
                </div>
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
                  <p className="text-[10px] text-ink-faint">下一个</p>
                  <p className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-accent">
                    {completed ? '✓' : target}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                icon={<RotateCcw size={14} />}
                onClick={() => startSchulte(size)}
              >
                重新开始
              </Button>
            </PanelSection>
          </>
        ) : (
          <>
            <PanelSection title="测试说明">
              <p className="text-[11px] leading-relaxed text-ink-faint">
                点击中央区域开始。等待背景变为强调色后尽快点击，共 {REACTION_ROUNDS} 轮；提前点击会被判定为抢跑，该轮不计入成绩。
              </p>
              <p className="text-[11px] leading-relaxed text-ink-faint">
                等待时间随机，避免预判。最终取 {REACTION_ROUNDS} 轮平均成绩，并将本地最佳平均成绩保存到当前浏览器。
              </p>
            </PanelSection>
            <PanelSection title="成绩">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
                  <p className="text-[10px] text-ink-faint">本轮进度</p>
                  <p className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-ink">
                    {times.length} / {REACTION_ROUNDS}
                  </p>
                </div>
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
                  <p className="text-[10px] text-ink-faint">5 轮平均</p>
                  <p className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-ink">
                    {stats.rounds > 0 ? formatMs(stats.average) : '—'}
                  </p>
                </div>
              </div>
              <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
                <p className="text-[10px] text-ink-faint">本地最佳平均</p>
                <p className="mt-0.5 font-mono text-[16px] font-semibold tabular-nums text-accent">
                  {reactionBest === null ? '暂无记录' : formatMs(reactionBest)}
                </p>
              </div>
              {times.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {times.map((time, index) => (
                    <span
                      key={index}
                      className="rounded-[var(--radius-pill)] border border-line bg-surface px-2 py-0.5 font-mono text-[10px] tabular-nums text-ink-soft"
                    >
                      第 {index + 1} 轮 {formatMs(time)}
                    </span>
                  ))}
                </div>
              )}
              <Button size="sm" variant="ghost" icon={<RotateCcw size={14} />} onClick={resetReaction}>
                清空本轮
              </Button>
            </PanelSection>
          </>
        )}
      </div>

      <div className="flex min-w-0 flex-col items-center gap-4">
        {mode === 'schulte' ? (
          <section className="surface-card w-full max-w-[500px] rounded-[var(--radius-card)] p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-ink">舒尔特方格</h2>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {size}×{size} · 目标 {completed ? '完成' : target}
              </span>
            </div>
            <div
              role="group"
              aria-label="舒尔特方格"
              className="grid gap-2"
              style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
            >
              {grid.map((value) => {
                const finished = value < target || completed;
                const isNext = !completed && value === target;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-label={`数字 ${value}`}
                    disabled={completed}
                    onClick={() => clickSchulteCell(value)}
                    className={`flex aspect-square items-center justify-center rounded-[var(--radius-control)] border font-mono font-semibold tabular-nums transition-natural ${
                      finished
                        ? 'border-line bg-elevated text-ink-faint'
                        : isNext
                          ? 'border-accent/60 bg-surface text-ink hover:bg-accent-soft'
                          : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-elevated'
                    } ${size === 5 ? 'text-[18px]' : 'text-[22px]'}`}
                  >
                    {value}
                  </button>
                );
              })}
            </div>
            {completed && (
              <div
                role="status"
                className="mt-3 rounded-[var(--radius-control)] border border-accent/30 bg-accent-soft px-3 py-2.5 text-center text-[12px] font-medium text-accent"
              >
                完成 {size}×{size} 舒尔特方格！用时 {formatDuration(elapsed)}
              </div>
            )}
            <p className="mt-3 text-center font-mono text-[10px] text-ink-faint">
              计时从 1 开始 · 点击错误数字不响应 · 全程本地
            </p>
          </section>
        ) : (
          <section className="surface-card w-full max-w-[520px] rounded-[var(--radius-card)] p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-ink">视觉反应测试</h2>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {times.length} / {REACTION_ROUNDS} 轮
              </span>
            </div>
            <button
              type="button"
              onClick={clickReactionTarget}
              className={`flex min-h-[280px] w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border border-line px-6 py-8 text-center transition-natural ${reactionTone}`}
            >
              <Timer size={30} strokeWidth={1.4} className="opacity-70" />
              <span className="text-[20px] font-semibold">{reactionLabel}</span>
              <span className="font-mono text-[11px] tabular-nums opacity-75">
                {phase === 'done'
                  ? `平均 ${formatMs(stats.average)} · 最佳 ${formatMs(stats.best)}`
                  : phase === 'waiting'
                    ? '不要提前点击，否则本轮作废'
                    : phase === 'ready'
                      ? '立即点击！'
                      : '按提示点击中央区域'}
              </span>
            </button>
            {phase === 'done' && (
              <div role="status" className="mt-3 rounded-[var(--radius-control)] border border-accent/30 bg-accent-soft px-3 py-2.5 text-center text-[12px] text-accent">
                5 轮平均 {formatMs(stats.average)}，最佳单轮 {formatMs(stats.best)}
              </div>
            )}
            <p className="mt-3 text-center font-mono text-[10px] text-ink-faint">
              防抢跑判定 · 5 轮平均 · 本地最佳记录
            </p>
          </section>
        )}
      </div>
    </ToolLayout>
  );
}
