import { Maximize, Minimize } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { usePersistentState } from '../../shared/hooks/usePersistentState';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import { Switch } from '../../shared/ui/Switch';
import { exitFullscreenSafely, requestFullscreenSafely } from '../../shared/utils/fullscreen';
import {
  DEFAULT_MARQUEE_SETTINGS,
  LED_MARQUEE_STORAGE_KEY,
  MARQUEE_FONT_MAX,
  MARQUEE_FONT_MIN,
  MARQUEE_SPEED_MAX,
  MARQUEE_SPEED_MIN,
  MARQUEE_TEXT_PRESETS,
  marqueeAnimationDuration,
  sanitizeMarqueeSettings,
  type MarqueeSettings,
} from './engine/marquee';

const FALLBACK: MarqueeSettings = DEFAULT_MARQUEE_SETTINGS;

const TEXT_COLORS = ['#FFD54A', '#FF5C5C', '#66E3FF', '#8CFF6B', '#FFFFFF', '#FF8AD8'] as const;
const BG_COLORS = ['#080808', '#0B1F3A', '#1A0A0A', '#0A1A10', '#2B1636', '#F2F0EA'] as const;

type SpeedPreset = 'slow' | 'medium' | 'fast';

const SPEED_PRESETS: readonly { value: SpeedPreset; label: string; speed: number }[] = [
  { value: 'slow', label: '慢速', speed: 60 },
  { value: 'medium', label: '标准', speed: 160 },
  { value: 'fast', label: '快速', speed: 320 },
];
const SPEED_PRESET_OPTIONS = SPEED_PRESETS.map((preset) => ({
  value: preset.value,
  label: preset.label,
}));

const MARQUEE_CSS = `
@keyframes ft-marquee-scroll {
  from { transform: translateX(0); }
  to { transform: translateX(-100%); }
}
`;

function MarqueeStage({
  settings,
  heightClass,
}: {
  settings: MarqueeSettings;
  heightClass: string;
}) {
  const text = settings.text.trim() || '请输入弹幕文字';
  const viewportWidth = typeof window === 'undefined' ? 1200 : window.innerWidth;
  const duration = marqueeAnimationDuration(
    text,
    settings.fontSize,
    settings.speed,
    Math.max(320, viewportWidth),
  );

  return (
    <div
      className={`relative w-full overflow-hidden ${heightClass}`}
      style={{ backgroundColor: settings.backgroundColor }}
      role="img"
      aria-label={`滚动弹幕：${text}`}
    >
      <div
        className="absolute inset-y-0 left-0 flex items-center whitespace-nowrap will-change-transform"
        style={{
          paddingLeft: '100%',
          animation: `ft-marquee-scroll ${duration} linear infinite`,
        }}
      >
        <span
          className="font-sans font-extrabold leading-none"
          style={{
            color: settings.textColor,
            fontSize: `${settings.fontSize}px`,
            letterSpacing: '0.02em',
            textShadow: settings.ledDots ? 'none' : '0 0 24px currentColor',
            opacity: settings.text.trim() ? 1 : 0.35,
          }}
        >
          {text}
        </span>
      </div>
      {settings.ledDots && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle, rgba(0, 0, 0, 0.62) 0.55px, transparent 1.35px)',
            backgroundSize: '5px 5px',
          }}
        />
      )}
    </div>
  );
}

export default function LedMarquee() {
  const [settings, setSettings] = usePersistentState<MarqueeSettings>(
    LED_MARQUEE_STORAGE_KEY,
    FALLBACK,
    sanitizeMarqueeSettings,
  );
  const [presenting, setPresenting] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);

  useEffect(() => {
    if (!presenting) return undefined;
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setPresenting(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPresenting(false);
        exitFullscreenSafely();
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [presenting]);

  const enterFullscreen = () => {
    setControlsVisible(true);
    setPresenting(true);
    requestFullscreenSafely();
  };

  const leaveFullscreen = () => {
    setPresenting(false);
    exitFullscreenSafely();
  };

  const canPlay = settings.text.trim().length > 0;
  const speedPreset: SpeedPreset =
    settings.speed <= 100 ? 'slow' : settings.speed <= 240 ? 'medium' : 'fast';
  const applySpeedPreset = (preset: SpeedPreset) => {
    const found = SPEED_PRESETS.find((item) => item.value === preset);
    if (found) setSettings({ ...settings, speed: found.speed });
  };

  return (
    <ToolLayout
      toolId="led-marquee"
      title="手持弹幕 / 应援灯牌"
      description="自定义滚动文字、字号、速度、文字与背景色，LED 点阵质感与全屏纯净播放"
      runtime="local"
      category="daily"
      icon="Megaphone"
      layout="split"
      headerActions={
        <Button
          size="sm"
          icon={<Maximize size={14} />}
          onClick={enterFullscreen}
          disabled={!canPlay}
        >
          全屏播放
        </Button>
      }
    >
      <style>{MARQUEE_CSS}</style>
      <div className="flex flex-col gap-5">
        <PanelSection title="弹幕内容">
          <input
            value={settings.text}
            onChange={(event) => setSettings({ ...settings, text: event.target.value.slice(0, 200) })}
            maxLength={200}
            placeholder="输入要滚动的文字"
            aria-label="弹幕文字"
            className="h-10 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-[13px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
          />
          <div className="flex flex-wrap gap-1.5">
            {MARQUEE_TEXT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setSettings({ ...settings, text: preset })}
                className="rounded-[var(--radius-pill)] border border-line bg-elevated px-2 py-0.5 text-[10px] text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
              >
                {preset}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            最多 200 个字符；输入内容会实时同步到右侧屏幕。
          </p>
        </PanelSection>

        <PanelSection title="外观" hint={`${settings.fontSize}px · ${settings.speed}px/s`}>
          <Slider
            label="字号"
            min={MARQUEE_FONT_MIN}
            max={MARQUEE_FONT_MAX}
            step={2}
            value={settings.fontSize}
            onChange={(fontSize) => setSettings({ ...settings, fontSize })}
          />
          <Slider
            label="滚动速度"
            min={MARQUEE_SPEED_MIN}
            max={MARQUEE_SPEED_MAX}
            step={10}
            value={settings.speed}
            onChange={(speed) => setSettings({ ...settings, speed })}
          />
          <div className="flex flex-col gap-1.5 text-[11px] text-ink-faint">
            速度预设
            <FluidSegmented
              layoutId="led-marquee-speed-preset"
              ariaLabel="滚动速度预设"
              options={SPEED_PRESET_OPTIONS}
              value={speedPreset}
              onChange={applySpeedPreset}
              compact
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[12px] text-ink-soft">
            <span>LED 点阵质感</span>
            <Switch
              checked={settings.ledDots}
              onChange={(ledDots) => setSettings({ ...settings, ledDots })}
              ariaLabel="LED 点阵质感"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="text-[11px] text-ink-faint">文字颜色</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {TEXT_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`文字颜色 ${color}`}
                  aria-pressed={settings.textColor === color}
                  onClick={() => setSettings({ ...settings, textColor: color })}
                  className={`h-6 w-6 rounded-full border-2 transition-natural ${
                    settings.textColor === color ? 'border-ink' : 'border-transparent hover:scale-110'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
              <input
                type="color"
                value={settings.textColor}
                onChange={(event) => setSettings({ ...settings, textColor: event.target.value.toUpperCase() })}
                aria-label="自定义文字颜色"
                className="h-7 w-9 cursor-pointer rounded border border-line bg-transparent"
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="text-[11px] text-ink-faint">背景颜色</p>
            <div className="flex flex-wrap items-center gap-1.5">
              {BG_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  aria-label={`背景颜色 ${color}`}
                  aria-pressed={settings.backgroundColor === color}
                  onClick={() => setSettings({ ...settings, backgroundColor: color })}
                  className={`h-6 w-6 rounded-[6px] border-2 transition-natural ${
                    settings.backgroundColor === color ? 'border-accent' : 'border-line hover:scale-110'
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
              <input
                type="color"
                value={settings.backgroundColor}
                onChange={(event) =>
                  setSettings({ ...settings, backgroundColor: event.target.value.toUpperCase() })
                }
                aria-label="自定义背景颜色"
                className="h-7 w-9 cursor-pointer rounded border border-line bg-transparent"
              />
            </div>
          </div>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <section className="surface-card overflow-hidden rounded-[var(--radius-card)]">
          <MarqueeStage settings={settings} heightClass="h-[220px] sm:h-[280px]" />
        </section>
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <p className="text-[11px] leading-relaxed text-ink-faint">
            全屏后点击屏幕可显隐控制条，按 Esc 退出。文字与颜色设置自动保存在本机。
          </p>
          <Button size="sm" icon={<Maximize size={14} />} onClick={enterFullscreen} disabled={!canPlay}>
            点此全屏播放
          </Button>
        </div>
      </div>

      {presenting && (
        <div
          className="fixed inset-0 z-[100] bg-black"
          role="dialog"
          aria-modal="true"
          aria-label="全屏弹幕播放"
          onClick={() => setControlsVisible((visible) => !visible)}
        >
          <MarqueeStage settings={settings} heightClass="h-full" />
          {controlsVisible && (
            <div
              className="absolute inset-x-0 top-0 flex items-center justify-between gap-2 bg-black/60 px-4 py-3 text-white backdrop-blur"
              onClick={(event) => event.stopPropagation()}
            >
              <p className="text-[11px] leading-relaxed text-white/80">
                全屏弹幕播放中 · 点击屏幕显隐控制条 · Esc / 退出全屏
              </p>
              <Button size="sm" icon={<Minimize size={14} />} onClick={leaveFullscreen}>
                退出全屏
              </Button>
            </div>
          )}
        </div>
      )}
    </ToolLayout>
  );
}
