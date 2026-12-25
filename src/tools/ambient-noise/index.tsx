import {
  AudioLines,
  CloudRain,
  Flame,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Timer,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { usePersistentState } from '../../shared/hooks/usePersistentState';
import { Button } from '../../shared/ui/Button';
import { Slider } from '../../shared/ui/Slider';
import { AmbientAudioEngine, isAmbientAudioSupported } from './audio';
import {
  advanceCountdown,
  AMBIENT_STORAGE_KEY,
  applyScenePreset,
  clampUnit,
  computeFadeMultiplier,
  computeNormalizedChannelGains,
  countActiveChannels,
  DEFAULT_MIXER_SETTINGS,
  detectActivePreset,
  formatTimerSeconds,
  sanitizeMixerSettings,
  SCENE_PRESETS,
  SOUNDS,
  TIMER_PRESETS,
  type MixerSettings,
  type PresetId,
  type SoundId,
} from './engine';

const SOUND_ICONS: Record<SoundId, ReactNode> = {
  rain: <CloudRain size={18} strokeWidth={1.7} />,
  ocean: <Waves size={18} strokeWidth={1.7} />,
  fireplace: <Flame size={18} strokeWidth={1.7} />,
  wind: <Wind size={18} strokeWidth={1.7} />,
  pink: <Radio size={18} strokeWidth={1.7} />,
  brown: <AudioLines size={18} strokeWidth={1.7} />,
};

export default function AmbientNoiseTool() {
  const [settings, setSettings] = usePersistentState<MixerSettings>(
    AMBIENT_STORAGE_KEY,
    DEFAULT_MIXER_SETTINGS,
    sanitizeMixerSettings,
  );
  const [playing, setPlaying] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [audioSupported, setAudioSupported] = useState(true);

  const engineRef = useRef<AmbientAudioEngine | null>(null);

  useEffect(() => {
    setAudioSupported(isAmbientAudioSupported());
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const fadeMultiplier = useMemo(
    () => computeFadeMultiplier(remainingSeconds, settings.fadeSeconds),
    [remainingSeconds, settings.fadeSeconds],
  );

  const isFading =
    playing &&
    remainingSeconds !== null &&
    remainingSeconds > 0 &&
    remainingSeconds <= settings.fadeSeconds;

  const gains = useMemo(
    () => computeNormalizedChannelGains(settings, playing, fadeMultiplier),
    [settings, playing, fadeMultiplier],
  );

  const activePreset = useMemo(() => detectActivePreset(settings), [settings]);
  const activeChannelCount = useMemo(() => countActiveChannels(settings), [settings]);

  // 同步多轨增益至 Web Audio 引擎
  useEffect(() => {
    if (!playing) {
      engineRef.current?.stopAll();
      return;
    }
    if (!engineRef.current) {
      engineRef.current = new AmbientAudioEngine();
    }
    engineRef.current.applyGains(gains);
  }, [playing, gains]);

  // 定时渐弱倒计时调度（每 250ms 刷新，保证淡出顺滑）
  useEffect(() => {
    if (!playing || remainingSeconds === null) return undefined;
    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        const next = advanceCountdown(prev, 0.25, settings.fadeSeconds);
        if (next.finished) {
          setPlaying(false);
          return null;
        }
        return next.remaining;
      });
    }, 250);
    return () => window.clearInterval(interval);
  }, [playing, remainingSeconds !== null, settings.fadeSeconds]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (settings.timerMinutes > 0 && remainingSeconds === null) {
      setRemainingSeconds(settings.timerMinutes * 60);
    }
    setPlaying(true);
  };

  const selectPreset = (presetId: PresetId) => {
    setSettings((prev) => applyScenePreset(prev, presetId));
    if (!playing) {
      if (settings.timerMinutes > 0 && remainingSeconds === null) {
        setRemainingSeconds(settings.timerMinutes * 60);
      }
      setPlaying(true);
    }
  };

  const selectTimer = (minutes: number) => {
    setSettings((prev) => ({ ...prev, timerMinutes: minutes }));
    if (minutes === 0) {
      setRemainingSeconds(null);
    } else {
      setRemainingSeconds(minutes * 60);
    }
  };

  const updateChannelVolume = (id: SoundId, volume: number) => {
    setSettings((prev) => ({
      ...prev,
      channels: {
        ...prev.channels,
        [id]: {
          volume: clampUnit(volume),
          muted: volume > 0 ? false : prev.channels[id].muted,
        },
      },
    }));
  };

  const toggleChannelMute = (id: SoundId) => {
    setSettings((prev) => ({
      ...prev,
      channels: {
        ...prev.channels,
        [id]: {
          ...prev.channels[id],
          muted: !prev.channels[id].muted,
        },
      },
    }));
  };

  const resetAll = () => {
    setPlaying(false);
    setRemainingSeconds(null);
    setSettings(DEFAULT_MIXER_SETTINGS);
  };

  return (
    <ToolLayout
      toolId="ambient-noise"
      title="专注白噪音混音台"
      description="纯 Web Audio API 程序实时合成 6 种自然与声学声景，独立混音、场景预设与定时渐弱关闭，零音频文件离线秒播"
      runtime="local"
      category="media"
      icon="Waves"
      layout="split"
      headerActions={
        <Button
          size="sm"
          variant="primary"
          icon={playing ? <Pause size={14} /> : <Play size={14} />}
          onClick={togglePlay}
        >
          {playing ? '暂停混音' : '开始播放'}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="主控台" hint={`${activeChannelCount} / 6 轨开启`}>
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="md"
              icon={playing ? <Pause size={16} /> : <Play size={16} />}
              onClick={togglePlay}
              className="flex-1"
            >
              {playing ? '暂停播放' : '开始播放'}
            </Button>
            <Button
              size="md"
              aria-label={settings.masterMuted ? '取消全局静音' : '全局静音'}
              aria-pressed={settings.masterMuted}
              icon={settings.masterMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              onClick={() =>
                setSettings((prev) => ({ ...prev, masterMuted: !prev.masterMuted }))
              }
            />
          </div>

          <Slider
            label="全局主音量"
            min={0}
            max={100}
            step={1}
            value={Math.round(settings.masterVolume * 100)}
            onChange={(val) =>
              setSettings((prev) => ({
                ...prev,
                masterVolume: clampUnit(val / 100),
                masterMuted: val > 0 ? false : prev.masterMuted,
              }))
            }
          />

          {!audioSupported && (
            <p role="status" className="text-[11px] leading-relaxed text-accent">
              当前环境不支持 Web Audio API，已安全切换为静默演示模式。
            </p>
          )}
        </PanelSection>

        <PanelSection title="精选场景预设" hint="一键混音">
          <div className="flex flex-col gap-2">
            {SCENE_PRESETS.map((preset) => {
              const active = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectPreset(preset.id)}
                  className={`rounded-[var(--radius-control)] border px-3 py-2.5 text-left transition-natural ${
                    active
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-elevated/60 text-ink-soft hover:border-line-strong hover:text-ink'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-ink">{preset.name}</span>
                    {active && (
                      <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink-faint">
                    {preset.description}
                  </p>
                </button>
              );
            })}
          </div>
        </PanelSection>

        <PanelSection
          title="定时渐弱关闭"
          hint={remainingSeconds !== null ? formatTimerSeconds(remainingSeconds) : '不限时'}
        >
          <div className="flex flex-wrap gap-1.5">
            {TIMER_PRESETS.map((mins) => {
              const active = settings.timerMinutes === mins;
              return (
                <button
                  key={mins}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectTimer(mins)}
                  className={`rounded-[var(--radius-pill)] border px-2.5 py-1 font-mono text-[11px] tabular-nums transition-natural ${
                    active
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-elevated text-ink-soft hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {mins === 0 ? '不限时' : `${mins}m`}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 text-[12px]">
            <span className="inline-flex items-center gap-1.5 text-ink-soft">
              <Timer size={13} strokeWidth={1.8} />
              {isFading ? '正在渐弱淡出' : '倒计时状态'}
            </span>
            <span className="font-mono font-semibold tabular-nums text-ink">
              {remainingSeconds !== null ? formatTimerSeconds(remainingSeconds) : '持续播放'}
            </span>
          </div>

          <p className="text-[11px] leading-relaxed text-ink-faint">
            结束前最后 {settings.fadeSeconds} 秒自动按余弦包络平滑淡出，不突兀打断心流。
          </p>

          <Button size="sm" variant="ghost" icon={<RotateCcw size={13} />} onClick={resetAll}>
            重置默认混音
          </Button>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        {/* 状态总览横幅 */}
        <section className="surface-card flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-card)] px-5 py-4">
          <div className="flex items-center gap-3">
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] border transition-natural ${
                playing && !settings.masterMuted
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-line bg-elevated text-ink-faint'
              }`}
            >
              <Waves size={20} strokeWidth={1.7} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-ink">
                  {playing
                    ? settings.masterMuted
                      ? '播放中（全局静音）'
                      : isFading
                        ? `正在渐弱关闭 · ${Math.round(fadeMultiplier * 100)}%`
                        : '正在实时合成声景'
                    : '已就绪 · 点击开始播放'}
                </h2>
              </div>
              <p className="mt-0.5 text-[11.5px] text-ink-faint">
                纯 Web Audio 立体声实时演算 · 无外部音频流 · 支持离线后台常驻
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 font-mono text-[12px] tabular-nums text-ink-soft">
            <div>
              <span className="text-ink-faint">活跃轨 </span>
              <span className="font-semibold text-ink">{activeChannelCount}/6</span>
            </div>
            <div>
              <span className="text-ink-faint">主音量 </span>
              <span className="font-semibold text-ink">
                {settings.masterMuted ? '0%' : `${Math.round(settings.masterVolume * 100)}%`}
              </span>
            </div>
          </div>
        </section>

        {/* 6 轨独立声景调音台 */}
        <section
          aria-label="6 轨声景混音台"
          className="grid gap-4 sm:grid-cols-2"
        >
          {SOUNDS.map((sound) => {
            const ch = settings.channels[sound.id];
            const pct = Math.round(ch.volume * 100);
            const active = playing && !settings.masterMuted && !ch.muted && ch.volume > 0;
            const liveGainPct = Math.round(gains[sound.id] * 100);

            return (
              <div
                key={sound.id}
                className={`surface-card flex flex-col gap-3 rounded-[var(--radius-card)] p-4 transition-natural ${
                  active ? 'border-line-strong' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] border transition-natural ${
                        active
                          ? 'border-accent/50 bg-accent-soft text-accent'
                          : 'border-line bg-elevated text-ink-soft'
                      }`}
                    >
                      {SOUND_ICONS[sound.id]}
                    </span>
                    <div>
                      <h3 className="text-[13.5px] font-semibold text-ink">{sound.name}</h3>
                      <p className="text-[11px] text-ink-faint">{sound.subtitle}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={ch.muted ? `取消静音 ${sound.name}` : `静音 ${sound.name}`}
                    aria-pressed={ch.muted}
                    onClick={() => toggleChannelMute(sound.id)}
                    className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border transition-natural ${
                      ch.muted
                        ? 'border-accent/50 bg-accent-soft text-accent'
                        : 'border-line bg-elevated text-ink-soft hover:border-line-strong hover:text-ink'
                    }`}
                  >
                    {ch.muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                  </button>
                </div>

                {/* 克制的输出电平条 */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                  <div
                    className="h-full rounded-full transition-natural"
                    style={{
                      width: `${ch.muted ? 0 : pct}%`,
                      backgroundColor: active ? 'var(--accent)' : 'var(--border-strong)',
                    }}
                  />
                </div>

                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    aria-label={`${sound.name}音量`}
                    min={0}
                    max={100}
                    step={1}
                    value={pct}
                    onChange={(event) =>
                      updateChannelVolume(sound.id, Number(event.target.value) / 100)
                    }
                    className="h-1.5 flex-1 cursor-pointer appearance-none rounded-[var(--radius-pill)] bg-elevated accent-[var(--accent)]"
                  />
                  <span className="w-11 text-right font-mono text-[12px] tabular-nums text-ink">
                    {ch.muted ? '静音' : `${pct}%`}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-ink-faint">
                  <span>{active ? '合成输出中' : ch.volume > 0 ? '待机' : '关闭'}</span>
                  <span>净增益 {liveGainPct}%</span>
                </div>
              </div>
            );
          })}
        </section>
      </div>
    </ToolLayout>
  );
}
