import { Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import { Switch } from '../../shared/ui/Switch';
import {
  isAudioSupported,
  playChime,
  primeAudio,
  startNoiseLoop,
  type NoiseLoop,
  type NoiseType,
} from './engine/audio';
import {
  POMODORO_MODES,
  POMODORO_MODE_MAP,
  completedInCycle,
  cyclePosition,
  formatPomodoroTime,
  getPomodoroSeconds,
  nextPomodoroMode,
  pomodoroProgress,
  type PomodoroMode,
} from './engine/pomodoro';

interface PomodoroStats {
  completedFocus: number;
  focusSeconds: number;
}

const STATS_STORAGE_KEY = 'fengtools-pomodoro-stats';

function readStats(): PomodoroStats {
  try {
    const raw = window.localStorage.getItem(STATS_STORAGE_KEY);
    if (!raw) return { completedFocus: 0, focusSeconds: 0 };
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const completedFocus = Number(parsed.completedFocus);
    const focusSeconds = Number(parsed.focusSeconds);
    return {
      completedFocus: Number.isFinite(completedFocus) && completedFocus > 0 ? Math.floor(completedFocus) : 0,
      focusSeconds: Number.isFinite(focusSeconds) && focusSeconds > 0 ? Math.floor(focusSeconds) : 0,
    };
  } catch {
    return { completedFocus: 0, focusSeconds: 0 };
  }
}

function writeStats(stats: PomodoroStats): void {
  try {
    window.localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // 忽略本地存储不可用
  }
}

const NOISE_OPTIONS: readonly { value: NoiseType | 'off'; label: string }[] = [
  { value: 'off', label: '关闭' },
  { value: 'white', label: '白噪音' },
  { value: 'pink', label: '粉红噪音' },
  { value: 'brown', label: '布朗噪音' },
];

/** WP-6：番茄钟与白噪音混音（Web Audio 实时合成，零外部音频文件）。 */
export default function PomodoroTimer() {
  const [mode, setMode] = useState<PomodoroMode>('focus');
  const [remaining, setRemaining] = useState(() => getPomodoroSeconds('focus'));
  const [running, setRunning] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [noise, setNoise] = useState<NoiseType | 'off'>('off');
  const [volume, setVolume] = useState(0.35);
  const [audioSupported, setAudioSupported] = useState(false);
  const [audioNote, setAudioNote] = useState('');
  const [stats, setStats] = useState<PomodoroStats>(() => readStats());
  const noiseRef = useRef<NoiseLoop | null>(null);

  const total = getPomodoroSeconds(mode);
  const progress = pomodoroProgress(remaining, total);
  const cycle = completedInCycle(stats.completedFocus);
  const positionInCycle = cyclePosition(stats.completedFocus);
  const circumference = 2 * Math.PI * 78;

  useEffect(() => {
    setAudioSupported(isAudioSupported());
  }, []);

  useEffect(() => {
    writeStats(stats);
  }, [stats]);

  useEffect(() => {
    if (!running) return undefined;
    const interval = window.setInterval(() => {
      setRemaining((previous) => (previous > 0 ? previous - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [running]);

  // 倒计时归零：切换到下一个模式并播放提示音。
  useEffect(() => {
    if (!running || remaining > 0) return;
    setRunning(false);
    const completedMode = mode;
    if (completedMode === 'focus') {
      const nextCount = stats.completedFocus + 1;
      setStats((previous) => ({
        completedFocus: previous.completedFocus + 1,
        focusSeconds: previous.focusSeconds + getPomodoroSeconds('focus'),
      }));
      const nextMode = nextPomodoroMode('focus', nextCount);
      setMode(nextMode);
      setRemaining(getPomodoroSeconds(nextMode));
      if (soundOn) playChime('focus');
    } else {
      setMode('focus');
      setRemaining(getPomodoroSeconds('focus'));
      if (soundOn) playChime('break');
    }
  }, [mode, remaining, running, soundOn, stats.completedFocus]);

  useEffect(
    () => () => {
      noiseRef.current?.stop();
      noiseRef.current = null;
    },
    [],
  );

  useEffect(() => {
    noiseRef.current?.setVolume(volume);
  }, [volume]);

  const changeMode = (nextMode: PomodoroMode) => {
    setRunning(false);
    setMode(nextMode);
    setRemaining(getPomodoroSeconds(nextMode));
  };

  const toggleRunning = () => {
    if (running) {
      setRunning(false);
      return;
    }
    if (remaining <= 0) setRemaining(getPomodoroSeconds(mode));
    if (soundOn) primeAudio();
    setRunning(true);
  };

  const resetTimer = () => {
    setRunning(false);
    setRemaining(getPomodoroSeconds(mode));
  };

  const stopNoise = () => {
    noiseRef.current?.stop();
    noiseRef.current = null;
  };

  const changeNoise = (next: NoiseType | 'off') => {
    stopNoise();
    setAudioNote('');
    if (next === 'off') {
      setNoise('off');
      return;
    }
    if (!audioSupported) {
      setNoise('off');
      setAudioNote('当前环境不支持 Web Audio，噪音与提示音已静默降级。');
      return;
    }
    const handle = startNoiseLoop(next, volume);
    if (!handle) {
      setNoise('off');
      setAudioNote('无法启动噪音播放，请检查浏览器音频权限。');
      return;
    }
    noiseRef.current = handle;
    setNoise(next);
  };

  const modeMeta = POMODORO_MODE_MAP[mode];
  const modeLabel = useMemo(() => modeMeta.label, [modeMeta]);

  return (
    <ToolLayout
      toolId="pomodoro-timer"
      title="番茄钟与白噪音混音"
      description="专注 / 短休 / 长休倒计时与循环统计，Web Audio 实时合成提示音与白 / 粉红 / 布朗噪音"
      runtime="local"
      category="daily"
      icon="Clock"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="计时模式">
          <FluidSegmented
            layoutId="pomodoro-mode"
            ariaLabel="番茄钟模式"
            options={POMODORO_MODES.map((item) => ({ value: item.id, label: item.label }))}
            value={mode}
            onChange={changeMode}
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">
            专注 25 分钟、短休 5 分钟、长休 15 分钟。每完成 4 次专注自动进入长休，休息结束回到专注。
          </p>
        </PanelSection>

        <PanelSection title="声音">
          <div className="flex items-center justify-between gap-2 text-[12px] text-ink-soft">
            <span>番茄结束提示音</span>
            <Switch
              checked={soundOn}
              onChange={(checked) => {
                setSoundOn(checked);
                if (checked) primeAudio();
              }}
              ariaLabel="番茄结束提示音"
              disabled={!audioSupported}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="flex items-center gap-1.5 text-[11px] text-ink-faint">
              <Volume2 size={13} strokeWidth={1.8} />
              环境噪音
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {NOISE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={noise === option.value}
                  disabled={!audioSupported && option.value !== 'off'}
                  onClick={() => changeNoise(option.value)}
                  className={`rounded-[var(--radius-control)] border px-2 py-1.5 text-[11px] transition-natural disabled:pointer-events-none disabled:opacity-40 ${
                    noise === option.value
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-elevated text-ink-soft hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <Slider
            label="噪音音量"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={setVolume}
          />
          {!audioSupported && (
            <p className="text-[11px] leading-relaxed text-ink-faint">
              当前环境不支持 AudioContext，提示音与环境噪音将优雅静默；计时与统计仍可正常使用。
            </p>
          )}
          {audioNote && (
            <p role="status" className="text-[11px] leading-relaxed text-accent">
              {audioNote}
            </p>
          )}
          <p className="text-[11px] leading-relaxed text-ink-faint">
            所有声音均由 Web Audio API 实时合成，不加载任何外部音频文件。
          </p>
        </PanelSection>

        <PanelSection title="循环统计">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
              <p className="text-[10px] text-ink-faint">已完成番茄</p>
              <p className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-ink">
                {stats.completedFocus}
              </p>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
              <p className="text-[10px] text-ink-faint">累计专注</p>
              <p className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-ink">
                {Math.round(stats.focusSeconds / 60)}
                <span className="ml-1 text-[10px] font-normal text-ink-faint">分钟</span>
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-ink-faint">本轮循环</span>
            <span className="flex items-center gap-1.5">
              {[0, 1, 2, 3].map((index) => (
                <span
                  key={index}
                  aria-hidden="true"
                  className={`h-2 w-2 rounded-full border ${
                    index < cycle ? 'border-accent bg-accent' : 'border-line-strong bg-surface'
                  }`}
                />
              ))}
              <span className="ml-1 font-mono text-[10px] tabular-nums text-ink-faint">
                {positionInCycle} / 4
              </span>
            </span>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setStats({ completedFocus: 0, focusSeconds: 0 })}
          >
            重置统计
          </Button>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col items-center gap-4">
        <section className="surface-card w-full max-w-[520px] rounded-[var(--radius-card)] p-5">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">{modeLabel}</h2>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">
              {running ? '计时中' : remaining === total ? '准备开始' : '已暂停'}
            </span>
          </div>

          <div className="flex flex-col items-center gap-3">
            <div className="relative h-[200px] w-[200px]">
              <svg viewBox="0 0 200 200" className="h-full w-full" aria-hidden="true">
                <circle
                  cx="100"
                  cy="100"
                  r="78"
                  fill="none"
                  stroke="var(--border-subtle)"
                  strokeWidth="6"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="78"
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - progress)}
                  transform="rotate(-90 100 100)"
                  className="transition-natural"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <p className="font-mono text-[38px] font-semibold tabular-nums leading-none text-ink">
                  {formatPomodoroTime(remaining)}
                </p>
                <p className="mt-2 text-[11px] text-ink-faint">
                  {modeMeta.label} · {Math.ceil(total / 60)} 分钟
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="primary"
                icon={running ? <Pause size={15} /> : <Play size={15} />}
                onClick={toggleRunning}
              >
                {running ? '暂停' : mode === 'focus' ? '开始专注' : '开始休息'}
              </Button>
              <Button icon={<RotateCcw size={14} />} onClick={resetTimer}>
                重置
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              {POMODORO_MODES.map((item) => (
                <span
                  key={item.id}
                  className={`rounded-[var(--radius-pill)] border px-2 py-0.5 font-mono text-[10px] tabular-nums ${
                    item.id === mode
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-elevated text-ink-faint'
                  }`}
                >
                  {item.label} {Math.round(item.seconds / 60)}m
                </span>
              ))}
            </div>
          </div>
        </section>

        <p className="text-center font-mono text-[10px] leading-relaxed text-ink-faint">
          本地计时 · Web Audio 实时合成 · 无外部音频依赖
        </p>
      </div>
    </ToolLayout>
  );
}
