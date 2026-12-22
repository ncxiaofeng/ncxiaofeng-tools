import { Eye, Monitor, Play, RotateCcw, Ruler, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import {
  BANK_CARD_WIDTH_MM,
  SCREEN_TEST_PATTERNS,
  bankCardHeightPx,
  buildInchTicks,
  buildMetricTicks,
  buildProtractorTicks,
  clampPxPerMm,
  defaultPxPerMm,
  nextPatternIndex,
  pxPerMmFromBankCard,
  type RulerTick,
} from './engine/screenCheck';

type Mode = 'dead-pixel' | 'ruler';
type CalibrationMethod = 'slider' | 'card';

const METRIC_LENGTH_MM = 150;
const INCH_LENGTH = 6;
const RULER_HEIGHT = 48;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function requestFullscreenSafely(): void {
  try {
    const request = document.documentElement.requestFullscreen;
    if (typeof request !== 'function') return;
    const result = request.call(document.documentElement);
    if (result && typeof result.catch === 'function') result.catch(() => undefined);
  } catch {
    // Fullscreen API 不可用时仍在当前窗口内全屏展示
  }
}

function exitFullscreenSafely(): void {
  try {
    if (!document.fullscreenElement) return;
    const exit = document.exitFullscreen;
    if (typeof exit !== 'function') return;
    const result = exit.call(document);
    if (result && typeof result.catch === 'function') result.catch(() => undefined);
  } catch {
    // 忽略退出全屏失败
  }
}

function RulerSvg({
  ticks,
  width,
  label,
}: {
  ticks: readonly RulerTick[];
  width: number;
  label: string;
}) {
  const labelled = ticks.filter((tick) => tick.label !== undefined);
  return (
    <svg
      role="img"
      aria-label={label}
      width={Math.max(1, width)}
      height={RULER_HEIGHT}
      viewBox={`0 0 ${Math.max(1, width)} ${RULER_HEIGHT}`}
      className="block"
    >
      <rect x={0} y={0} width={Math.max(1, width)} height={RULER_HEIGHT} fill="var(--bg-surface)" />
      <line
        x1={0}
        y1={0.5}
        x2={Math.max(1, width)}
        y2={0.5}
        stroke="var(--text-primary)"
        strokeOpacity={0.4}
        strokeWidth={1}
      />
      {ticks.map((tick, index) => {
        const tickLength = Math.min(RULER_HEIGHT - 16, 8 + tick.level * 5);
        return (
          <line
            key={`tick-${index}`}
            x1={tick.positionPx}
            y1={0}
            x2={tick.positionPx}
            y2={tickLength}
            stroke="var(--text-primary)"
            strokeOpacity={tick.level >= 2 ? 0.8 : 0.45}
            strokeWidth={tick.level >= 2 ? 1 : 0.8}
          />
        );
      })}
      {labelled.map((tick, index) => {
        const nearStart = tick.positionPx <= 1;
        const nearEnd = tick.positionPx >= width - 1;
        const anchor = nearStart ? 'start' : nearEnd ? 'end' : 'middle';
        const textX = nearStart ? tick.positionPx + 2 : nearEnd ? tick.positionPx - 2 : tick.positionPx;
        return (
          <text
            key={`label-${index}`}
            x={textX}
            y={RULER_HEIGHT - 8}
            textAnchor={anchor}
            fontSize={11}
            fill="var(--text-primary)"
            fillOpacity={0.78}
            fontFamily="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
          >
            {tick.label}
          </text>
        );
      })}
    </svg>
  );
}

function Protractor() {
  const ticks = useMemo(() => buildProtractorTicks(), []);
  const radius = 170;
  const width = 420;
  const height = 236;
  const centerX = width / 2;
  const centerY = 204;

  return (
    <svg
      role="img"
      aria-label="角度量角器"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="block max-w-full"
    >
      <path
        d={`M ${centerX - radius} ${centerY} A ${radius} ${radius} 0 0 1 ${centerX + radius} ${centerY}`}
        fill="var(--bg-elevated)"
        stroke="var(--text-primary)"
        strokeOpacity={0.5}
        strokeWidth={1.2}
      />
      <path
        d={`M ${centerX - radius + 28} ${centerY} A ${radius - 28} ${radius - 28} 0 0 1 ${centerX + radius - 28} ${centerY}`}
        fill="none"
        stroke="var(--text-primary)"
        strokeOpacity={0.18}
        strokeWidth={1}
      />
      <line
        x1={centerX - radius}
        y1={centerY}
        x2={centerX + radius}
        y2={centerY}
        stroke="var(--text-primary)"
        strokeOpacity={0.5}
        strokeWidth={1.2}
      />
      {ticks.map((tick) => {
        const radians = (tick.angle * Math.PI) / 180;
        const tickLength = tick.level === 2 ? 22 : tick.level === 1 ? 14 : 7;
        const outerX = centerX + Math.cos(radians) * radius;
        const outerY = centerY - Math.sin(radians) * radius;
        const innerX = centerX + Math.cos(radians) * (radius - tickLength);
        const innerY = centerY - Math.sin(radians) * (radius - tickLength);
        return (
          <line
            key={`protractor-tick-${tick.angle}`}
            x1={innerX}
            y1={innerY}
            x2={outerX}
            y2={outerY}
            stroke="var(--text-primary)"
            strokeOpacity={tick.level === 2 ? 0.8 : 0.45}
            strokeWidth={tick.level === 2 ? 1 : 0.8}
          />
        );
      })}
      {ticks
        .filter((tick) => tick.label !== undefined)
        .map((tick) => {
          const radians = (tick.angle * Math.PI) / 180;
          const labelRadius = radius - 38;
          return (
            <text
              key={`protractor-label-${tick.angle}`}
              x={centerX + Math.cos(radians) * labelRadius}
              y={centerY - Math.sin(radians) * labelRadius}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={11}
              fill="var(--text-primary)"
              fillOpacity={0.78}
            >
              {tick.label}
            </text>
          );
        })}
      <circle cx={centerX} cy={centerY} r={2.5} fill="var(--text-primary)" fillOpacity={0.7} />
    </svg>
  );
}

/** WP-5：屏幕坏点检测与可校准直尺 —— 全屏纯色/灰阶/渐变/彩条检测 + 厘米/英寸直尺与量角器。 */
export default function ScreenCheck() {
  const [mode, setMode] = useState<Mode>('dead-pixel');

  const [testing, setTesting] = useState(false);
  const [patternIndex, setPatternIndex] = useState(0);
  const enteredFullscreenRef = useRef(false);

  const [calibrationMethod, setCalibrationMethod] = useState<CalibrationMethod>('slider');
  const [pxPerMm, setPxPerMm] = useState(defaultPxPerMm());
  const [cardWidthPx, setCardWidthPx] = useState(Math.round(defaultPxPerMm() * BANK_CARD_WIDTH_MM));

  const effectivePxPerMm =
    calibrationMethod === 'card' ? pxPerMmFromBankCard(cardWidthPx) : pxPerMm;

  const currentPattern = SCREEN_TEST_PATTERNS[patternIndex] ?? SCREEN_TEST_PATTERNS[0]!;

  const exitTest = useCallback(() => {
    setTesting(false);
    exitFullscreenSafely();
  }, []);

  const startTest = useCallback((index = 0) => {
    setPatternIndex(nextPatternIndex(index, 0));
    setTesting(true);
    enteredFullscreenRef.current = true;
    requestFullscreenSafely();
  }, []);

  // 检测过程中的点击 / 方向键切换与 Esc 退出；Fullscreen API 不可用时也能工作。
  useEffect(() => {
    if (!testing) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        exitTest();
        return;
      }
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown' || event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        setPatternIndex((index) => nextPatternIndex(index, 1));
        return;
      }
      if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        setPatternIndex((index) => nextPatternIndex(index, -1));
      }
    };

    const onFullscreenChange = () => {
      // 浏览器接管 Esc 退出全屏时，也同步关闭检测层。
      if (document.fullscreenElement === null) setTesting(false);
    };

    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [testing, exitTest]);

  // 卸载时清理由本工具进入的全屏状态。
  useEffect(
    () => () => {
      if (enteredFullscreenRef.current && document.fullscreenElement) exitFullscreenSafely();
    },
    [],
  );

  const metricTicks = useMemo(
    () => buildMetricTicks(effectivePxPerMm, METRIC_LENGTH_MM),
    [effectivePxPerMm],
  );
  const inchTicks = useMemo(() => buildInchTicks(effectivePxPerMm, INCH_LENGTH), [effectivePxPerMm]);
  const metricWidth = METRIC_LENGTH_MM * effectivePxPerMm;
  const inchWidth = INCH_LENGTH * 25.4 * effectivePxPerMm;
  const referenceCardWidth = BANK_CARD_WIDTH_MM * effectivePxPerMm;
  const referenceCardHeight = bankCardHeightPx(effectivePxPerMm);

  const changeCalibrationMethod = (next: CalibrationMethod) => {
    if (next === calibrationMethod) return;
    if (next === 'slider') {
      setPxPerMm(Number(clampPxPerMm(effectivePxPerMm).toFixed(2)));
    } else {
      setCardWidthPx(clamp(Math.round(effectivePxPerMm * BANK_CARD_WIDTH_MM), 200, 500));
    }
    setCalibrationMethod(next);
  };

  const resetCalibration = () => {
    setPxPerMm(defaultPxPerMm());
    setCardWidthPx(Math.round(defaultPxPerMm() * BANK_CARD_WIDTH_MM));
  };

  return (
    <ToolLayout
      toolId="screen-check"
      title="屏幕坏点检测与可校准直尺"
      description="纯色 / 灰阶 / 渐变 / 彩条全屏检测，以及以银行卡或滑块校准的厘米英寸直尺与量角器"
      runtime="local"
      category="hardware"
      icon="Monitor"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="工作模式">
          <FluidSegmented
            layoutId="screen-check-mode"
            ariaLabel="屏幕检测模式"
            options={[
              { value: 'dead-pixel', label: '坏点与色彩检测' },
              { value: 'ruler', label: '直尺与量角器' },
            ]}
            value={mode}
            onChange={setMode}
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">
            全部检测与校准均在当前设备的浏览器内完成，不读取也不上传任何文件或设备信息。
          </p>
        </PanelSection>

        {mode === 'dead-pixel' ? (
          <>
            <PanelSection title="全屏检测" hint={`${SCREEN_TEST_PATTERNS.length} 项`}>
              <Button
                variant="primary"
                icon={<Play size={15} />}
                onClick={() => startTest(0)}
              >
                开始全屏检测
              </Button>
              <p className="text-[11px] leading-relaxed text-ink-faint">
                检测时点击画面、按方向键 / 空格可切换下一项；按 Esc 或右上角退出按钮结束。浏览器不支持
                Fullscreen API 时会自动在当前窗口内全屏展示。
              </p>
            </PanelSection>

            <PanelSection title="检测口诀">
              <ul className="flex list-disc flex-col gap-1.5 pl-4 text-[12px] leading-relaxed text-ink-soft">
                <li>纯黑画面检查亮点与漏光，纯白画面检查暗点与坏点。</li>
                <li>红 / 绿 / 蓝分别检查对应子像素是否缺失或卡死。</li>
                <li>灰阶与渐变检查亮暗过渡是否断层，彩条检查色彩还原。</li>
                <li>检测时请擦净屏幕并关闭省电 / 夜间模式，避免误判。</li>
              </ul>
            </PanelSection>
          </>
        ) : (
          <>
            <PanelSection title="校准方式" hint="px/mm">
              <FluidSegmented
                layoutId="screen-check-calibration"
                ariaLabel="直尺校准方式"
                options={[
                  { value: 'slider', label: '滑块 px/mm' },
                  { value: 'card', label: '银行卡 85.6mm' },
                ]}
                value={calibrationMethod}
                onChange={changeCalibrationMethod}
              />
              {calibrationMethod === 'slider' ? (
                <Slider
                  label="每毫米像素数 (px/mm)"
                  min={1}
                  max={10}
                  step={0.01}
                  value={Number(pxPerMm.toFixed(2))}
                  onChange={(value) => setPxPerMm(Number(value.toFixed(2)))}
                />
              ) : (
                <Slider
                  label="屏幕上的银行卡宽度 (px)"
                  min={200}
                  max={500}
                  step={1}
                  value={cardWidthPx}
                  onChange={setCardWidthPx}
                />
              )}
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[11px] tabular-nums text-ink-faint">
                  当前比例 {effectivePxPerMm.toFixed(2)} px/mm · 约 {(effectivePxPerMm * 10).toFixed(1)} px/cm
                </p>
                <Button size="sm" variant="ghost" icon={<RotateCcw size={14} />} onClick={resetCalibration}>
                  恢复默认
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-faint">
                银行卡按 ISO/IEC 7810 ID-1 标准宽 85.6mm、高 53.98mm。把右侧示意框调整至与实体卡等宽即可完成校准；
                校准前请保持浏览器缩放为 100%。
              </p>
            </PanelSection>

            <PanelSection title="量角器">
              <p className="text-[12px] leading-relaxed text-ink-soft">
                右侧量角器提供 0–180° 刻度（1° 小刻度、5° 中刻度、10° 数字标注），可用于快速比对屏幕上的角度。
              </p>
            </PanelSection>
          </>
        )}
      </div>

      <div className="flex flex-col gap-5">
        {mode === 'dead-pixel' ? (
          <>
            <div className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <Monitor size={15} strokeWidth={1.7} />
                  检测序列
                </h2>
                <span className="font-mono text-[11px] text-ink-faint">点击任意项直接开始</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {SCREEN_TEST_PATTERNS.map((pattern, index) => (
                  <button
                    key={pattern.id}
                    type="button"
                    onClick={() => startTest(index)}
                    className="flex items-center gap-2.5 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-2 text-left transition-natural hover:border-line-strong hover:bg-surface"
                  >
                    <span
                      aria-hidden="true"
                      className="h-8 w-8 shrink-0 rounded-[6px] border border-line-strong"
                      style={{ background: pattern.background }}
                    />
                    <span className="min-w-0">
                      <span className="block text-[12px] font-medium text-ink">{pattern.label}</span>
                      <span className="block truncate text-[11px] text-ink-faint">{pattern.hint}</span>
                    </span>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
                全屏检测层会覆盖整个窗口；如浏览器处于全屏状态，也可按 Esc 退出。检测结束后返回本页面。
              </p>
            </div>

            <div className="surface-card flex min-h-56 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong p-8 text-center">
              <Eye size={30} strokeWidth={1.4} className="text-ink-faint" />
              <p className="mt-3 text-[13px] font-medium text-ink">找一块干净的屏幕，开始逐项检测</p>
              <p className="mt-1 max-w-md font-mono text-[11px] leading-relaxed text-ink-faint">
                建议在光线较暗的环境下检查纯黑，在明亮环境下检查纯白与色彩
              </p>
            </div>
          </>
        ) : (
          <>
            <PanelSection title="银行卡参考" hint={`${BANK_CARD_WIDTH_MM} × 53.98 mm`}>
              <div className="flex min-h-32 items-center justify-center overflow-auto rounded-[var(--radius-control)] border border-line bg-elevated p-4">
                <div
                  role="img"
                  aria-label="银行卡尺寸参考框"
                  style={{ width: referenceCardWidth, height: referenceCardHeight }}
                  className={`relative flex shrink-0 flex-col overflow-hidden rounded-[12px] border border-line-strong bg-surface p-3 shadow-[var(--shadow-panel)] ${
                    referenceCardHeight < 96 ? 'justify-end' : 'justify-between'
                  }`}
                >
                  {referenceCardHeight >= 96 && (
                    <span
                      aria-hidden="true"
                      className="h-5 w-7 rounded-[4px] border border-line-strong bg-elevated"
                    />
                  )}
                  <span className="block w-full truncate font-mono text-[10px] leading-none tracking-widest text-ink-faint">
                    85.6 × 53.98 mm
                  </span>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-faint">
                将实体银行卡贴在屏幕上，对齐左右边缘；若示意框比实体卡宽，调小数值，反之调大。
              </p>
            </PanelSection>

            <div className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <Ruler size={15} strokeWidth={1.7} />
                  厘米直尺
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  {METRIC_LENGTH_MM} mm · 最小刻度 1 mm
                </span>
              </div>
              <div className="overflow-x-auto pb-2">
                <div className="w-max rounded-[var(--radius-control)] border border-line bg-surface shadow-[var(--rim-light)]">
                  <RulerSvg ticks={metricTicks} width={metricWidth} label="厘米直尺" />
                </div>
              </div>
            </div>

            <div className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                  <Ruler size={15} strokeWidth={1.7} />
                  英寸直尺
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  {INCH_LENGTH} in · 最小刻度 1/16 in
                </span>
              </div>
              <div className="overflow-x-auto pb-2">
                <div className="w-max rounded-[var(--radius-control)] border border-line bg-surface shadow-[var(--rim-light)]">
                  <RulerSvg ticks={inchTicks} width={inchWidth} label="英寸直尺" />
                </div>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-ink-faint">
                直尺像素长度由校准比例实时换算；浏览器缩放、系统显示缩放都会影响结果，校准前请保持一致。
              </p>
            </div>

            <div className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">角度量角器</h2>
                <span className="font-mono text-[11px] text-ink-faint">0°–180° · 1° 刻度</span>
              </div>
              <div className="flex justify-center overflow-x-auto rounded-[var(--radius-control)] border border-line bg-elevated p-3">
                <Protractor />
              </div>
            </div>
          </>
        )}
      </div>

      {testing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`屏幕检测：${currentPattern.label}`}
          className="fixed inset-0 z-[100] flex cursor-pointer items-end justify-center"
          style={{ background: currentPattern.background }}
          onClick={() => setPatternIndex((index) => nextPatternIndex(index, 1))}
        >
          <button
            type="button"
            aria-label="退出检测"
            onClick={(event) => {
              event.stopPropagation();
              exitTest();
            }}
            className="absolute right-4 top-4 inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-pill)] px-3 text-[12px] font-medium"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.42)', color: '#FFFFFF' }}
          >
            <X size={14} />
            退出 (Esc)
          </button>
          <p
            className="pointer-events-none mb-8 rounded-[var(--radius-pill)] px-4 py-2 text-center font-mono text-[11px]"
            style={{ backgroundColor: 'rgba(0, 0, 0, 0.42)', color: '#FFFFFF' }}
          >
            {patternIndex + 1} / {SCREEN_TEST_PATTERNS.length} · {currentPattern.label} — {currentPattern.hint} ·
            点击 / 方向键切换 · Esc 退出
          </p>
        </div>
      )}
    </ToolLayout>
  );
}
