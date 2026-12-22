import { Maximize, Minimize } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { usePersistentState } from '../../shared/hooks/usePersistentState';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Switch } from '../../shared/ui/Switch';
import { exitFullscreenSafely, requestFullscreenSafely } from '../../shared/utils/fullscreen';
import {
  CLOCK_STYLE_MAP,
  CLOCK_THEMES,
  DEFAULT_CLOCK_SETTINGS,
  FLIP_CLOCK_STORAGE_KEY,
  formatClockText,
  getClockDisplay,
  sanitizeClockSettings,
  type ClockDisplay,
  type ClockSettings,
  type ClockStyle,
  type ClockTheme,
} from './engine/clock';

const FALLBACK: ClockSettings = DEFAULT_CLOCK_SETTINGS;
const STYLE_OPTIONS = CLOCK_THEMES.map((theme) => ({ value: theme.value, label: theme.label }));

const FLIP_CSS = `
@keyframes ft-flip-in {
  0% { transform: rotateX(0deg); opacity: 1; }
  46% { transform: rotateX(-88deg); opacity: 0.2; }
  54% { transform: rotateX(88deg); opacity: 0.2; }
  100% { transform: rotateX(0deg); opacity: 1; }
}
.ft-flip-digit {
  animation: ft-flip-in 380ms cubic-bezier(0.22, 1, 0.36, 1);
  transform-origin: center center;
  backface-visibility: hidden;
}
`;

function useClockNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let interval = 0;
    const timeout = window.setTimeout(() => {
      setNow(new Date());
      interval = window.setInterval(() => setNow(new Date()), 1000);
    }, 1000 - (Date.now() % 1000));
    return () => {
      window.clearTimeout(timeout);
      if (interval) window.clearInterval(interval);
    };
  }, []);
  return now;
}

function FlipDigit({
  value,
  theme,
  large,
}: {
  value: string;
  theme: ClockTheme;
  large: boolean;
}) {
  const [flipKey, setFlipKey] = useState(0);
  const previous = useRef(value);
  useEffect(() => {
    if (previous.current !== value) {
      previous.current = value;
      setFlipKey((key) => key + 1);
    }
  }, [value]);

  return (
    <span
      aria-hidden="true"
      className="relative inline-flex items-center justify-center overflow-hidden font-mono font-semibold tabular-nums leading-none"
      style={{
        width: large ? 'clamp(86px, 16vw, 196px)' : 'clamp(54px, 9vw, 92px)',
        height: large ? 'clamp(122px, 22vw, 280px)' : 'clamp(78px, 13vw, 132px)',
        fontSize: large ? 'clamp(68px, 18vw, 220px)' : 'clamp(42px, 10vw, 104px)',
        backgroundColor: theme.digitBackground,
        color: theme.foreground,
        border: `1px solid ${theme.digitBorder}`,
        borderRadius: large ? '18px' : '12px',
        boxShadow:
          'inset 0 1px 0 rgba(255, 255, 255, 0.08), inset 0 -10px 24px rgba(0, 0, 0, 0.22), 0 18px 36px rgba(0, 0, 0, 0.28)',
      }}
    >
      <span key={flipKey} className={flipKey > 0 ? 'ft-flip-digit block' : 'block'}>
        {value}
      </span>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-1/2 h-px"
        style={{ backgroundColor: theme.background, opacity: 0.75 }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2"
        style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.09), transparent)' }}
      />
    </span>
  );
}

function Colon({ theme, large }: { theme: ClockTheme; large: boolean }) {
  return (
    <span
      aria-hidden="true"
      className="font-mono font-semibold leading-none"
      style={{
        color: theme.foreground,
        fontSize: large ? 'clamp(48px, 10vw, 130px)' : 'clamp(32px, 6vw, 64px)',
        opacity: 0.85,
      }}
    >
      :
    </span>
  );
}

function ClockFace({
  display,
  theme,
  showSeconds,
  large,
}: {
  display: ClockDisplay;
  theme: ClockTheme;
  showSeconds: boolean;
  large: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex items-center justify-center gap-1 sm:gap-1.5">
        <div className="flex gap-1">
          {display.hours.split('').map((value, index) => (
            <FlipDigit key={`h-${index}`} value={value} theme={theme} large={large} />
          ))}
        </div>
        <Colon theme={theme} large={large} />
        <div className="flex gap-1">
          {display.minutes.split('').map((value, index) => (
            <FlipDigit key={`m-${index}`} value={value} theme={theme} large={large} />
          ))}
        </div>
        {showSeconds && (
          <>
            <Colon theme={theme} large={large} />
            <div className="flex gap-1">
              {display.seconds.split('').map((value, index) => (
                <FlipDigit key={`s-${index}`} value={value} theme={theme} large={large} />
              ))}
            </div>
          </>
        )}
        {display.period && (
          <span
            className="ml-1 self-start font-mono text-[11px] font-semibold tracking-widest"
            style={{ color: theme.muted }}
          >
            {display.period}
          </span>
        )}
      </div>
      {display.date && (
        <p
          className="text-center font-mono text-[11px] tracking-wide tabular-nums"
          style={{ color: theme.muted }}
        >
          {display.date}
        </p>
      )}
    </div>
  );
}

export default function FlipClock() {
  const [settings, setSettings] = usePersistentState<ClockSettings>(
    FLIP_CLOCK_STORAGE_KEY,
    FALLBACK,
    sanitizeClockSettings,
  );
  const [presenting, setPresenting] = useState(false);
  const now = useClockNow();
  const theme = CLOCK_STYLE_MAP[settings.style] ?? CLOCK_STYLE_MAP.midnight;
  const display = getClockDisplay(now, settings);

  useEffect(() => {
    if (!presenting) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPresenting(false);
        exitFullscreenSafely();
      }
    };
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setPresenting(false);
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [presenting]);

  const enterFullscreen = () => {
    setPresenting(true);
    requestFullscreenSafely();
  };

  const leaveFullscreen = () => {
    setPresenting(false);
    exitFullscreenSafely();
  };

  return (
    <ToolLayout
      toolId="flip-clock"
      title="全屏翻页时钟"
      description="暗房拟物翻页时钟：12 / 24 小时制、秒数与日期显示、三种主题配色与安全全屏"
      runtime="local"
      category="daily"
      icon="Clock"
      layout="single"
      headerActions={
        <Button size="sm" icon={<Maximize size={14} />} onClick={enterFullscreen}>
          全屏
        </Button>
      }
    >
      <style>{FLIP_CSS}</style>
      <div className="flex flex-col gap-5">
        <section
          className="overflow-hidden rounded-[var(--radius-card)] border"
          style={{
            backgroundColor: theme.background,
            borderColor: 'var(--border-subtle)',
            boxShadow: 'var(--shadow-panel)',
          }}
        >
          <div
            role="timer"
            aria-label={formatClockText(now, settings)}
            className="flex flex-col items-center justify-center px-3 py-12 sm:py-16"
          >
            <ClockFace display={display} theme={theme} showSeconds={settings.showSeconds} large={false} />
          </div>
        </section>

        <PanelSection title="时钟设置" hint="自动保存到本机">
          <div className="flex items-center justify-between gap-2 text-[12px] text-ink-soft">
            <span>12 小时制</span>
            <Switch
              checked={settings.hour12}
              onChange={(hour12) => setSettings({ ...settings, hour12 })}
              ariaLabel="12 小时制"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[12px] text-ink-soft">
            <span>显示秒数</span>
            <Switch
              checked={settings.showSeconds}
              onChange={(showSeconds) => setSettings({ ...settings, showSeconds })}
              ariaLabel="显示秒数"
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-[12px] text-ink-soft">
            <span>显示日期</span>
            <Switch
              checked={settings.showDate}
              onChange={(showDate) => setSettings({ ...settings, showDate })}
              ariaLabel="显示日期"
            />
          </div>
          <div className="flex flex-col gap-1.5 text-[11px] text-ink-faint">
            主题配色
            <FluidSegmented
              layoutId="flip-clock-style"
              ariaLabel="时钟主题配色"
              options={STYLE_OPTIONS}
              value={settings.style}
              onChange={(style: ClockStyle) => setSettings({ ...settings, style })}
              compact
            />
          </div>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            全屏时使用浏览器 Fullscreen API；若当前环境不支持或被拒绝，会在当前页面内铺满窗口展示，按 Esc 或点击右上角退出。
          </p>
        </PanelSection>

        <p className="text-center font-mono text-[10px] leading-relaxed text-ink-faint">
          本地时钟 · 无网络请求 · 每秒自动翻页
        </p>
      </div>

      {presenting && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center px-4"
          style={{ backgroundColor: theme.background, color: theme.foreground }}
          role="dialog"
          aria-modal="true"
          aria-label="全屏翻页时钟"
        >
          <ClockFace display={display} theme={theme} showSeconds={settings.showSeconds} large />
          <button
            type="button"
            onClick={leaveFullscreen}
            aria-label="退出全屏"
            className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-1.5 text-[11px] transition-natural"
            style={{
              color: theme.foreground,
              backgroundColor: theme.digitBackground,
              borderColor: theme.digitBorder,
            }}
          >
            <Minimize size={13} />
            退出全屏
          </button>
        </div>
      )}
    </ToolLayout>
  );
}
