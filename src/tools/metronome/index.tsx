import { AudioLines, Minus, Pause, Play, Plus, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { usePersistentState } from '../../shared/hooks/usePersistentState';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import { Switch } from '../../shared/ui/Switch';
import {
  getOrCreateAudioContext,
  isMetronomeAudioSupported,
  playMetronomeClick,
  resumeAudioContext,
} from './engine/audio';
import {
  ACCENT_GAIN,
  BPM_MAX,
  BPM_MIN,
  DEFAULT_METRONOME_SETTINGS,
  METRONOME_STORAGE_KEY,
  TIME_SIGNATURES,
  TIME_SIGNATURE_MAP,
  beatAccentLevel,
  clampBpm,
  nextBeat,
  sanitizeMetronomeSettings,
  tapTempo,
  type MetronomeSettings,
  type TimeSignatureId,
} from './engine/metronome';

const FALLBACK: MetronomeSettings = DEFAULT_METRONOME_SETTINGS;
const SIGNATURE_OPTIONS = TIME_SIGNATURES.map((signature) => ({
  value: signature.id,
  label: signature.label,
}));
const QUICK_BPMS = [60, 90, 120, 160, 200] as const;

export default function Metronome() {
  const [settings, setSettings] = usePersistentState<MetronomeSettings>(
    METRONOME_STORAGE_KEY,
    FALLBACK,
    sanitizeMetronomeSettings,
  );
  const [running, setRunning] = useState(false);
  const [beat, setBeat] = useState(0);
  const [audioSupported, setAudioSupported] = useState(false);
  const [audioNote, setAudioNote] = useState('');
  const [tapCount, setTapCount] = useState(0);

  const bpmRef = useRef(settings.bpm);
  const volumeRef = useRef(settings.volume);
  const tapsRef = useRef<number[]>([]);

  useEffect(() => {
    bpmRef.current = settings.bpm;
  }, [settings.bpm]);

  useEffect(() => {
    volumeRef.current = settings.volume;
  }, [settings.volume]);

  useEffect(() => {
    setAudioSupported(isMetronomeAudioSupported());
  }, []);

  // 节拍调度：优先 Web Audio 精确预排（lookahead），否则以视觉节拍灯降级运行。
  useEffect(() => {
    if (!running) return undefined;

    let cancelled = false;
    const visualTimers: number[] = [];
    let schedulerTimer = 0;
    let fallbackTimer = 0;
    const signature = TIME_SIGNATURE_MAP[settings.signature] ?? TIME_SIGNATURE_MAP['4/4'];
    const context = settings.sound ? getOrCreateAudioContext() : null;

    if (settings.sound && context) {
      resumeAudioContext(context);
    } else if (settings.sound) {
      setAudioNote('当前环境无法使用 Web Audio，节拍声音已静默降级，视觉节拍灯仍会正常工作。');
    }

    if (context && settings.sound) {
      const startVisual = (delayMs: number, index: number) => {
        const timer = window.setTimeout(() => {
          if (!cancelled) setBeat(index);
        }, Math.max(0, delayMs));
        visualTimers.push(timer);
      };
      // 立即点亮强拍，随后由预排时间驱动视觉节拍灯。
      startVisual(30, 0);
      let nextTime = context.currentTime + 0.055;
      let nextIndex = 0;
      const scheduleAheadSeconds = 0.14;

      const tick = () => {
        if (cancelled) return;
        try {
          while (nextTime < context.currentTime + scheduleAheadSeconds) {
            playMetronomeClick(
              context,
              nextTime,
              beatAccentLevel(nextIndex, settings.signature),
              volumeRef.current,
            );
            startVisual((nextTime - context.currentTime) * 1000, nextIndex);
            nextIndex = nextBeat(nextIndex, signature.beatsPerBar);
            nextTime += 60 / bpmRef.current;
          }
        } catch {
          // AudioContext 意外关闭时保持视觉节拍继续运行。
        }
        schedulerTimer = window.setTimeout(tick, 25);
      };
      tick();
    } else {
      let nextIndex = 0;
      const tick = () => {
        if (cancelled) return;
        setBeat(nextIndex);
        nextIndex = nextBeat(nextIndex, signature.beatsPerBar);
        fallbackTimer = window.setTimeout(tick, 60000 / bpmRef.current);
      };
      tick();
    }

    return () => {
      cancelled = true;
      visualTimers.forEach((timer) => window.clearTimeout(timer));
      if (schedulerTimer) window.clearTimeout(schedulerTimer);
      if (fallbackTimer) window.clearTimeout(fallbackTimer);
    };
  }, [running, settings.signature, settings.sound, audioSupported]);


  const beatsPerBar = TIME_SIGNATURE_MAP[settings.signature]?.beatsPerBar ?? 4;
  const activeBeat = running ? beat : -1;

  const toggleRunning = () => {
    if (running) {
      setRunning(false);
      setBeat(-1);
      return;
    }
    setBeat(0);
    if (settings.sound) {
      if (!audioSupported) {
        setAudioNote('当前环境不支持 AudioContext，节拍器将只显示视觉节拍灯。');
      } else {
        const context = getOrCreateAudioContext();
        if (context) {
          resumeAudioContext(context);
          setAudioNote('');
        }
      }
    }
    setRunning(true);
  };

  const handleTap = () => {
    const now = Date.now();
    const previous = tapsRef.current;
    const recent = previous.length > 0 && now - previous[previous.length - 1]! > 2500 ? [] : previous;
    const nextTaps = [...recent, now].slice(-7);
    tapsRef.current = nextTaps;
    setTapCount(nextTaps.length);
    const bpm = tapTempo(nextTaps, 6);
    if (bpm !== null) setSettings((current) => ({ ...current, bpm }));
  };

  const nudgeBpm = (delta: number) => {
    setSettings((current) => ({ ...current, bpm: clampBpm(current.bpm + delta) }));
  };

  return (
    <ToolLayout
      toolId="metronome"
      title="专业节拍器"
      description="30–240 BPM、Tap Tempo 点击测速、2/4 · 3/4 · 4/4 · 6/8 拍号、强弱拍区分与 Web Audio 精准节拍音"
      runtime="local"
      category="daily"
      icon="AudioLines"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="速度" hint={`${settings.bpm} BPM`}>
          <Slider
            label="BPM（30–240）"
            min={BPM_MIN}
            max={BPM_MAX}
            step={1}
            value={settings.bpm}
            onChange={(bpm) => setSettings({ ...settings, bpm: clampBpm(bpm) })}
          />
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              icon={<Minus size={14} />}
              onClick={() => nudgeBpm(-1)}
              aria-label="BPM 减 1"
              disabled={settings.bpm <= BPM_MIN}
            >
              减 1
            </Button>
            <Button
              size="sm"
              icon={<Plus size={14} />}
              onClick={() => nudgeBpm(1)}
              aria-label="BPM 加 1"
              disabled={settings.bpm >= BPM_MAX}
            >
              加 1
            </Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_BPMS.map((bpm) => (
              <button
                key={bpm}
                type="button"
                onClick={() => setSettings({ ...settings, bpm })}
                aria-pressed={settings.bpm === bpm}
                className={`rounded-[var(--radius-pill)] border px-2 py-0.5 font-mono text-[10px] tabular-nums transition-natural ${
                  settings.bpm === bpm
                    ? 'border-accent bg-accent-soft text-ink'
                    : 'border-line bg-elevated text-ink-faint hover:text-ink'
                }`}
              >
                {bpm}
              </button>
            ))}
          </div>
        </PanelSection>

        <PanelSection title="拍号与声音" hint={`每小节 ${beatsPerBar} 拍`}>
          <FluidSegmented
            layoutId="metronome-signature"
            ariaLabel="拍号"
            options={SIGNATURE_OPTIONS}
            value={settings.signature}
            onChange={(signature: TimeSignatureId) => setSettings({ ...settings, signature })}
            compact
          />
          <div className="flex items-center justify-between gap-2 text-[12px] text-ink-soft">
            <span className="flex items-center gap-1.5">
              <Volume2 size={13} strokeWidth={1.8} />
              节拍声音
            </span>
            <Switch
              checked={settings.sound}
              onChange={(sound) => setSettings({ ...settings, sound })}
              ariaLabel="节拍声音"
              disabled={!audioSupported}
            />
          </div>
          <Slider
            label="音量"
            min={0}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(volume) => setSettings({ ...settings, volume })}
          />
          {audioNote && (
            <p role="status" className="text-[11px] leading-relaxed text-accent">
              {audioNote}
            </p>
          )}
          <p className="text-[11px] leading-relaxed text-ink-faint">
            强拍音高与音量为 {Math.round(ACCENT_GAIN.strong * 100)}%，弱拍为{' '}
            {Math.round(ACCENT_GAIN.weak * 100)}%；6/8 拍第 4 拍额外作为次强拍。全部声音由 Web Audio
            实时合成，不使用外部音频文件。
          </p>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col items-center gap-4">
        <section className="surface-card w-full max-w-[560px] rounded-[var(--radius-card)] p-5 sm:p-8">
          <div className="flex items-center justify-center gap-2 text-[11px] uppercase tracking-wide text-ink-faint">
            <AudioLines size={14} strokeWidth={1.8} />
            Metronome
          </div>
          <div className="mt-4 flex items-end justify-center gap-2">
            <span
              className={`font-mono text-[72px] font-semibold leading-none tabular-nums tracking-tight transition-natural sm:text-[92px] ${
                running ? 'text-ink' : 'text-ink-soft'
              }`}
            >
              {settings.bpm}
            </span>
            <span className="pb-3 text-[13px] text-ink-faint">BPM</span>
          </div>

          <div className="mt-6 flex items-center justify-center gap-2.5" aria-label={`节拍灯，共 ${beatsPerBar} 拍`}>
            {Array.from({ length: beatsPerBar }, (_, index) => {
              const accent = beatAccentLevel(index, settings.signature);
              const active = activeBeat === index;
              const size = accent === 'strong' ? 'h-4 w-4' : accent === 'medium' ? 'h-3.5 w-3.5' : 'h-3 w-3';
              const activeColor =
                accent === 'strong'
                  ? 'border-transparent bg-accent'
                  : accent === 'medium'
                    ? 'border-transparent bg-accent/70'
                    : 'border-transparent bg-ink-soft';
              return (
                <span
                  key={index}
                  aria-hidden="true"
                  className={`rounded-full border transition-natural ${size} ${
                    active ? `${activeColor} scale-125` : 'border-line bg-elevated'
                  }`}
                />
              );
            })}
          </div>
          <p className="mt-2 text-center font-mono text-[11px] tabular-nums text-ink-faint">
            {settings.signature} · {running ? `第 ${beat + 1} 拍` : '待开始'}
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <Button
              size="md"
              variant="primary"
              icon={running ? <Pause size={16} /> : <Play size={16} />}
              onClick={toggleRunning}
            >
              {running ? '停止' : '开始'}
            </Button>
            <Button size="md" onClick={handleTap}>
              Tap 测速
            </Button>
            <button
              type="button"
              onClick={() => {
                tapsRef.current = [];
                setTapCount(0);
              }}
              className="rounded-[var(--radius-control)] px-2 py-1 text-[11px] text-ink-faint transition-natural hover:bg-elevated hover:text-ink"
            >
              清除点击
            </button>
          </div>
          <p className="mt-2 text-center text-[11px] text-ink-faint">
            {tapCount >= 2
              ? `已记录最近 ${tapCount} 次点击，依据间隔均值自动更新 BPM。`
              : '连续点击「Tap 测速」多次，即可自动测得速度。'}
          </p>
        </section>

        <p className="text-center font-mono text-[10px] leading-relaxed text-ink-faint">
          本地节拍 · Web Audio 实时合成 · 不依赖任何音频文件
        </p>
      </div>
    </ToolLayout>
  );
}
