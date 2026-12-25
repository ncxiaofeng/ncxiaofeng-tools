import {
  ChevronDown,
  ChevronUp,
  FlipHorizontal2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { usePersistentState } from '../../shared/hooks/usePersistentState';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import { Switch } from '../../shared/ui/Switch';
import { exitFullscreenSafely, requestFullscreenSafely } from '../../shared/utils/fullscreen';
import {
  analyzeScript,
  clampFontSize,
  clampGuidePosition,
  clampLineHeight,
  clampMarginX,
  clampSpeed,
  computeScrollProgress,
  DEFAULT_SCRIPT,
  DEFAULT_TELEPROMPTER_SETTINGS,
  estimateScrollDurationSeconds,
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  formatDuration,
  GUIDE_POS_MAX,
  GUIDE_POS_MIN,
  LINE_HEIGHT_MAX,
  LINE_HEIGHT_MIN,
  MARGIN_X_MAX,
  MARGIN_X_MIN,
  sanitizeTeleprompterSettings,
  SPEED_MAX,
  SPEED_MIN,
  stepSpeed,
  TELEPROMPTER_STORAGE_KEY,
  type TeleprompterSettings,
} from './engine';

type StageTab = 'preview' | 'edit';

const STAGE_TAB_OPTIONS: ReadonlyArray<{ value: StageTab; label: string }> = [
  { value: 'preview', label: '提词舞台' },
  { value: 'edit', label: '编辑讲稿' },
];

const SPEED_SHORTCUTS = [
  { label: '慢速', speed: 40 },
  { label: '标准', speed: 65 },
  { label: '偏快', speed: 105 },
  { label: '快速', speed: 155 },
] as const;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'TEXTAREA' || tag === 'INPUT' || target.isContentEditable;
}

export default function TeleprompterTool() {
  const [settings, setSettings] = usePersistentState<TeleprompterSettings>(
    TELEPROMPTER_STORAGE_KEY,
    DEFAULT_TELEPROMPTER_SETTINGS,
    sanitizeTeleprompterSettings,
  );
  const [stageTab, setStageTab] = useState<StageTab>('preview');
  const [playing, setPlaying] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [progress, setProgress] = useState(0);

  const inlineStageRef = useRef<HTMLDivElement>(null);
  const fullscreenStageRef = useRef<HTMLDivElement>(null);
  const scrollPosRef = useRef(0);
  const speedRef = useRef(settings.speed);

  useEffect(() => {
    speedRef.current = settings.speed;
  }, [settings.speed]);

  const activeStage = useCallback(
    () => (fullscreen ? fullscreenStageRef.current : inlineStageRef.current),
    [fullscreen],
  );

  const analysis = useMemo(() => analyzeScript(settings.script), [settings.script]);
  const estimatedScrollSec = useMemo(
    () => estimateScrollDurationSeconds(settings.script, settings, fullscreen ? 1200 : 840),
    [settings, fullscreen],
  );

  const resetScroll = useCallback(() => {
    setPlaying(false);
    scrollPosRef.current = 0;
    setProgress(0);
    if (inlineStageRef.current) inlineStageRef.current.scrollTop = 0;
    if (fullscreenStageRef.current) fullscreenStageRef.current.scrollTop = 0;
  }, []);

  const enterFullscreen = useCallback(() => {
    setStageTab('preview');
    setControlsVisible(true);
    setFullscreen(true);
    requestFullscreenSafely();
  }, []);

  const leaveFullscreen = useCallback(() => {
    setFullscreen(false);
    exitFullscreenSafely();
  }, []);

  // 全屏状态同步
  useEffect(() => {
    if (!fullscreen) return undefined;
    const onFsChange = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [fullscreen]);

  // 切换全屏/非全屏时同步当前滚动位置
  useEffect(() => {
    const el = activeStage();
    if (el) {
      el.scrollTop = scrollPosRef.current;
    }
  }, [fullscreen, stageTab, activeStage]);

  // 高帧率亚像素平滑滚动
  useEffect(() => {
    if (!playing) return undefined;
    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const el = activeStage();
      if (el) {
        const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
        if (maxScroll > 0) {
          scrollPosRef.current = Math.min(maxScroll, scrollPosRef.current + speedRef.current * dt);
          el.scrollTop = scrollPosRef.current;
          setProgress(computeScrollProgress(scrollPosRef.current, maxScroll));
          if (scrollPosRef.current >= maxScroll - 0.5) {
            setPlaying(false);
            return;
          }
        }
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [playing, activeStage]);

  // 全局快捷键：Space 播放/暂停，Up/Down 调速，M 镜像，R 回顶，Esc 退出全屏
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && fullscreen) {
        event.preventDefault();
        leaveFullscreen();
        return;
      }
      if (isEditableElement(event.target)) return;

      if (event.code === 'Space' || event.key === ' ') {
        event.preventDefault();
        setStageTab('preview');
        setPlaying((prev) => !prev);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSettings((prev) => ({ ...prev, speed: stepSpeed(prev.speed, 10) }));
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setSettings((prev) => ({ ...prev, speed: stepSpeed(prev.speed, -10) }));
      } else if (event.key === 'm' || event.key === 'M') {
        event.preventDefault();
        setSettings((prev) => ({ ...prev, mirrored: !prev.mirrored }));
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault();
        resetScroll();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [fullscreen, leaveFullscreen, resetScroll, setSettings]);

  const handleManualScroll = (el: HTMLDivElement) => {
    scrollPosRef.current = el.scrollTop;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    setProgress(computeScrollProgress(el.scrollTop, maxScroll));
  };

  const renderPrompterBody = (
    containerRef: React.RefObject<HTMLDivElement | null>,
    isFull: boolean,
  ) => (
    <div
      className={`relative overflow-hidden bg-[var(--frame-black)] text-[var(--frame-ink)] ${
        isFull ? 'h-full w-full' : 'h-[480px] rounded-[var(--radius-card)] border border-line'
      }`}
    >
      {/* 上下轻柔暗角，聚焦视线至引导线附近 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-16 bg-gradient-to-b from-black/80 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-20 bg-gradient-to-t from-black/85 to-transparent"
      />

      {/* 阅读引导线 */}
      {settings.showGuide && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
          style={{ top: `${settings.guidePosition}%` }}
        >
          <span className="h-2.5 w-2.5 -translate-x-1 rotate-45 bg-accent" />
          <div className="h-px flex-1 bg-accent/65" />
          <span className="h-2.5 w-2.5 translate-x-1 rotate-45 bg-accent" />
        </div>
      )}

      {/* 可滚动讲稿舞台 */}
      <div
        ref={containerRef}
        onScroll={(event) => handleManualScroll(event.currentTarget)}
        className="h-full overflow-y-auto scroll-auto"
        style={{
          paddingLeft: `${settings.marginX}%`,
          paddingRight: `${settings.marginX}%`,
        }}
      >
        <div
          className="mx-auto max-w-5xl px-6 transition-transform duration-200"
          style={{
            paddingTop: `${settings.guidePosition}vh`,
            paddingBottom: '68vh',
            transform: settings.mirrored ? 'scaleX(-1)' : 'none',
            fontSize: `${settings.fontSize}px`,
            lineHeight: settings.lineHeight,
          }}
        >
          {settings.script.trim() ? (
            settings.script.split(/\r?\n/).map((line, index) => (
              <p
                key={index}
                className={line.trim() ? 'mb-5 font-medium tracking-wide' : 'h-6'}
              >
                {line || '\u00A0'}
              </p>
            ))
          ) : (
            <p className="text-center text-lg opacity-50">
              请在「编辑讲稿」中粘贴或输入演讲词…
            </p>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <ToolLayout
      toolId="teleprompter"
      title="演讲镜像提词器"
      description="支持自由粘贴讲稿、水平镜像适配分光镜、阅读引导线、快捷键实时变速与一键全屏专注提词"
      runtime="local"
      category="media"
      icon="ScrollText"
      layout="split"
      headerActions={
        <>
          <Button
            size="sm"
            variant="primary"
            icon={playing ? <Pause size={14} /> : <Play size={14} />}
            onClick={() => {
              setStageTab('preview');
              setPlaying((prev) => !prev);
            }}
          >
            {playing ? '暂停 (Space)' : '开始提词'}
          </Button>
          <Button size="sm" icon={<Maximize size={14} />} onClick={enterFullscreen}>
            全屏专注
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="滚动控制" hint={`${settings.speed} px/s · ${progress}%`}>
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="md"
              icon={playing ? <Pause size={16} /> : <Play size={16} />}
              onClick={() => {
                setStageTab('preview');
                setPlaying((prev) => !prev);
              }}
              className="flex-1"
            >
              {playing ? '暂停' : '播放'}
            </Button>
            <Button size="md" aria-label="回到顶部" icon={<RotateCcw size={15} />} onClick={resetScroll} />
          </div>

          <Slider
            label="滚动速度 (px/s)"
            min={SPEED_MIN}
            max={SPEED_MAX}
            step={5}
            value={settings.speed}
            onChange={(speed) => setSettings((prev) => ({ ...prev, speed: clampSpeed(speed) }))}
          />

          <div className="flex flex-wrap gap-1.5">
            {SPEED_SHORTCUTS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                aria-pressed={settings.speed === preset.speed}
                onClick={() => setSettings((prev) => ({ ...prev, speed: preset.speed }))}
                className={`rounded-[var(--radius-pill)] border px-2.5 py-0.5 font-mono text-[11px] tabular-nums transition-natural ${
                  settings.speed === preset.speed
                    ? 'border-accent bg-accent-soft text-ink'
                    : 'border-line bg-elevated text-ink-soft hover:text-ink'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </PanelSection>

        <PanelSection title="版面与镜像">
          <Slider
            label="字号 (px)"
            min={FONT_SIZE_MIN}
            max={FONT_SIZE_MAX}
            step={2}
            value={settings.fontSize}
            onChange={(fontSize) =>
              setSettings((prev) => ({ ...prev, fontSize: clampFontSize(fontSize) }))
            }
          />
          <Slider
            label="行距"
            min={LINE_HEIGHT_MIN}
            max={LINE_HEIGHT_MAX}
            step={0.05}
            value={settings.lineHeight}
            onChange={(lineHeight) =>
              setSettings((prev) => ({ ...prev, lineHeight: clampLineHeight(lineHeight) }))
            }
          />
          <Slider
            label="左右页边距 (%)"
            min={MARGIN_X_MIN}
            max={MARGIN_X_MAX}
            step={1}
            value={settings.marginX}
            onChange={(marginX) =>
              setSettings((prev) => ({ ...prev, marginX: clampMarginX(marginX) }))
            }
          />

          <div className="flex items-center justify-between gap-2 pt-1 text-[12px] text-ink-soft">
            <span className="inline-flex items-center gap-1.5">
              <FlipHorizontal2 size={13} strokeWidth={1.8} />
              水平镜像（分光镜模式）
            </span>
            <Switch
              checked={settings.mirrored}
              onChange={(mirrored) => setSettings((prev) => ({ ...prev, mirrored }))}
              ariaLabel="水平镜像"
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[12px] text-ink-soft">
            <span>阅读引导线</span>
            <Switch
              checked={settings.showGuide}
              onChange={(showGuide) => setSettings((prev) => ({ ...prev, showGuide }))}
              ariaLabel="阅读引导线"
            />
          </div>

          {settings.showGuide && (
            <Slider
              label="引导线高度 (%)"
              min={GUIDE_POS_MIN}
              max={GUIDE_POS_MAX}
              step={1}
              value={settings.guidePosition}
              onChange={(guidePosition) =>
                setSettings((prev) => ({
                  ...prev,
                  guidePosition: clampGuidePosition(guidePosition),
                }))
              }
            />
          )}
        </PanelSection>

        <PanelSection title="讲稿预估">
          <dl className="grid grid-cols-2 gap-2 text-[12px]">
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-2">
              <dt className="text-[11px] text-ink-faint">有效字/词</dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                {analysis.effectiveWords}
              </dd>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-2">
              <dt className="text-[11px] text-ink-faint">段落数</dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                {analysis.paragraphs}
              </dd>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-2">
              <dt className="text-[11px] text-ink-faint">口播参考</dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                {formatDuration(analysis.estimatedReadingSeconds)}
              </dd>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-2">
              <dt className="text-[11px] text-ink-faint">滚速预估</dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums text-ink">
                {formatDuration(estimatedScrollSec)}
              </dd>
            </div>
          </dl>
          <p className="font-mono text-[10.5px] leading-relaxed text-ink-faint">
            快捷键：Space 播停 · ↑/↓ 变速 · M 镜像 · R 回顶
          </p>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FluidSegmented
            layoutId="teleprompter-stage-tab"
            ariaLabel="舞台视图切换"
            options={STAGE_TAB_OPTIONS}
            value={stageTab}
            onChange={setStageTab}
            compact
            className="w-[220px]"
          />
          <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-ink-faint">
            {settings.mirrored && (
              <span className="rounded-[var(--radius-pill)] border border-accent/50 bg-accent-soft px-2 py-0.5 text-accent">
                镜像开启
              </span>
            )}
            <span>进度 {progress}%</span>
          </div>
        </div>

        {stageTab === 'preview' ? (
          renderPrompterBody(inlineStageRef, false)
        ) : (
          <section className="surface-card rounded-[var(--radius-card)] p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <label
                htmlFor="teleprompter-script-editor"
                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink"
              >
                <ScrollText size={14} strokeWidth={1.8} />
                演讲讲稿内容
              </label>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSettings((prev) => ({ ...prev, script: DEFAULT_SCRIPT }))}
                >
                  恢复示例稿
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSettings((prev) => ({ ...prev, script: '' }))}
                >
                  清空
                </Button>
              </div>
            </div>
            <textarea
              id="teleprompter-script-editor"
              value={settings.script}
              onChange={(event) =>
                setSettings((prev) => ({ ...prev, script: event.target.value }))
              }
              placeholder="在此粘贴或编写演讲稿，支持自动换行与分段…"
              className="min-h-[420px] w-full resize-y rounded-[var(--radius-control)] border border-line bg-canvas p-4 text-sm leading-relaxed text-ink outline-none transition-natural focus:border-accent"
            />
          </section>
        )}
      </div>

      {/* 全屏专注提词覆盖层 */}
      {fullscreen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="全屏提词模式"
          className="fixed inset-0 z-[100] bg-[var(--frame-black)]"
          onClick={() => setControlsVisible((v) => !v)}
        >
          {renderPrompterBody(fullscreenStageRef, true)}

          {controlsVisible && (
            <div
              className="glass-strong fixed bottom-6 left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-[var(--radius-pill)] border border-line-strong px-4 py-2 shadow-[var(--shadow-popover)]"
              onClick={(event) => event.stopPropagation()}
            >
              <Button
                size="sm"
                variant="primary"
                icon={playing ? <Pause size={14} /> : <Play size={14} />}
                onClick={() => setPlaying((prev) => !prev)}
              >
                {playing ? '暂停' : '播放'}
              </Button>
              <Button
                size="sm"
                aria-label="减速"
                icon={<ChevronDown size={14} />}
                onClick={() =>
                  setSettings((prev) => ({ ...prev, speed: stepSpeed(prev.speed, -10) }))
                }
              />
              <span className="min-w-16 text-center font-mono text-[12px] tabular-nums text-ink">
                {settings.speed} px/s
              </span>
              <Button
                size="sm"
                aria-label="加速"
                icon={<ChevronUp size={14} />}
                onClick={() =>
                  setSettings((prev) => ({ ...prev, speed: stepSpeed(prev.speed, 10) }))
                }
              />
              <Button
                size="sm"
                aria-pressed={settings.mirrored}
                icon={<FlipHorizontal2 size={14} />}
                onClick={() => setSettings((prev) => ({ ...prev, mirrored: !prev.mirrored }))}
              >
                镜像
              </Button>
              <Button size="sm" icon={<RotateCcw size={14} />} onClick={resetScroll}>
                回顶
              </Button>
              <Button size="sm" variant="ghost" icon={<Minimize size={14} />} onClick={leaveFullscreen}>
                退出
              </Button>
            </div>
          )}
        </div>
      )}
    </ToolLayout>
  );
}
