import { Download, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { canvasToBlob, downloadBlob } from '../../shared/utils/image';
import { compileExpression, type CompiledExpression } from './engine/parser';
import {
  DEFAULT_VIEWPORT,
  VIEW_PRESETS,
  buildTicks,
  panViewport,
  type Viewport,
  zoomViewport,
  worldToScreen,
} from './engine/plot';

interface Curve {
  id: number;
  expression: string;
  color: string;
}

interface CompiledCurve extends Curve {
  fn: CompiledExpression | null;
  error: string;
}

const CURVE_COLORS = ['#d93829', '#2f6fed', '#1b9e77', '#8a63d2', '#c9892b', '#d95b95'];
const EXPORT_WIDTH = 1200;
const EXPORT_HEIGHT = 800;

const INITIAL_CURVES: Curve[] = [
  { id: 1, expression: 'sin(x)', color: CURVE_COLORS[0]! },
  { id: 2, expression: 'cos(x)', color: CURVE_COLORS[1]! },
];

function formatTick(value: number, step: number): string {
  if (!Number.isFinite(value)) return '';
  if (value === 0) return '0';
  const digits = Math.max(0, Math.min(6, Math.ceil(-Math.log10(step)) + 1));
  const text = value.toFixed(digits);
  return text.replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
}

function readCssVar(name: string, fallback: string): string {
  try {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
  } catch {
    return fallback;
  }
}

function renderPlot(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  viewport: Viewport,
  curves: readonly CompiledCurve[],
): void {
  const surface = readCssVar('--bg-surface', '#12161e');
  const ink = readCssVar('--text-primary', '#f3f4f6');
  const muted = readCssVar('--text-muted', '#8c92a0');
  const line = readCssVar('--border-subtle', 'rgba(255,255,255,0.08)');

  context.save();
  context.fillStyle = surface;
  context.fillRect(0, 0, width, height);

  const spanX = viewport.xMax - viewport.xMin;
  const spanY = viewport.yMax - viewport.yMin;
  const xTicks = buildTicks(viewport.xMin, viewport.xMax, Math.max(3, Math.floor(width / 90)));
  const yTicks = buildTicks(viewport.yMin, viewport.yMax, Math.max(2, Math.floor(height / 64)));
  const xStep = xTicks.length > 1 ? Math.abs(xTicks[1]! - xTicks[0]!) : spanX / 8;
  const yStep = yTicks.length > 1 ? Math.abs(yTicks[1]! - yTicks[0]!) : spanY / 8;

  // 网格
  context.lineWidth = 1;
  context.strokeStyle = line;
  context.beginPath();
  for (const tick of xTicks) {
    const { px } = worldToScreen(viewport, width, height, tick, 0);
    context.moveTo(px + 0.5, 0);
    context.lineTo(px + 0.5, height);
  }
  for (const tick of yTicks) {
    const { py } = worldToScreen(viewport, width, height, 0, tick);
    context.moveTo(0, py + 0.5);
    context.lineTo(width, py + 0.5);
  }
  context.stroke();

  // 坐标轴
  const axisY = worldToScreen(viewport, width, height, 0, 0).py;
  const axisX = worldToScreen(viewport, width, height, 0, 0).px;
  context.strokeStyle = muted;
  context.globalAlpha = 0.65;
  context.lineWidth = 1.25;
  if (axisY >= 0 && axisY <= height) {
    context.beginPath();
    context.moveTo(0, axisY + 0.5);
    context.lineTo(width, axisY + 0.5);
    context.stroke();
  }
  if (axisX >= 0 && axisX <= width) {
    context.beginPath();
    context.moveTo(axisX + 0.5, 0);
    context.lineTo(axisX + 0.5, height);
    context.stroke();
  }
  context.globalAlpha = 1;

  // 刻度文字
  context.fillStyle = muted;
  context.font = '10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  context.textBaseline = 'top';
  context.textAlign = 'center';
  for (const tick of xTicks) {
    if (Math.abs(tick) < xStep * 1e-9) continue;
    const { px } = worldToScreen(viewport, width, height, tick, 0);
    context.fillText(formatTick(tick, xStep), px, height - 14);
  }
  context.textAlign = 'right';
  context.textBaseline = 'middle';
  for (const tick of yTicks) {
    if (Math.abs(tick) < yStep * 1e-9) continue;
    const { py } = worldToScreen(viewport, width, height, 0, tick);
    context.fillText(formatTick(tick, yStep), Math.max(28, Math.min(width - 4, axisX - 4)), py);
  }

  // 曲线：逐像素采样，非有限值与剧烈跳变处断线，避免 tan / 1/x 出现错误连线。
  const maxJump = spanY * 20;
  const sampleCount = Math.max(200, Math.min(1600, Math.round(width * 1.25)));
  for (const curve of curves) {
    if (!curve.fn) continue;
    context.strokeStyle = curve.color;
    context.lineWidth = 2;
    context.lineJoin = 'round';
    context.lineCap = 'round';
    context.beginPath();
    let previousY: number | null = null;
    let segmentOpen = false;
    for (let index = 0; index <= sampleCount; index += 1) {
      const x = viewport.xMin + (index / sampleCount) * spanX;
      let y: number;
      try {
        y = curve.fn(x);
      } catch {
        y = Number.NaN;
      }
      const valid = Number.isFinite(y) && Math.abs(y) < 1e12;
      if (!valid) {
        previousY = null;
        segmentOpen = false;
        continue;
      }
      if (previousY !== null && Math.abs(y - previousY) > maxJump) {
        segmentOpen = false;
      }
      const { px, py } = worldToScreen(viewport, width, height, x, y);
      if (segmentOpen) {
        context.lineTo(px, py);
      } else {
        context.moveTo(px, py);
        segmentOpen = true;
      }
      previousY = y;
    }
    context.stroke();
  }

  // 图例
  const legendCurves = curves.filter((curve) => curve.fn);
  if (legendCurves.length > 0) {
    context.font = '11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    context.textBaseline = 'middle';
    context.textAlign = 'left';
    legendCurves.forEach((curve, index) => {
      const y = 18 + index * 18;
      context.strokeStyle = curve.color;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(12, y);
      context.lineTo(30, y);
      context.stroke();
      context.fillStyle = ink;
      context.fillText(curve.expression, 36, y);
    });
  }
  context.restore();
}

/** WP-6：2D 数学函数图像绘制器（安全解析器 + 多曲线 + 拖拽缩放 + PNG 导出）。 */
export default function FunctionPlot() {
  const [curves, setCurves] = useState<Curve[]>(INITIAL_CURVES);
  const [viewport, setViewport] = useState<Viewport>(DEFAULT_VIEWPORT);
  const [preset, setPreset] = useState('standard');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nextId = useRef(3);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; viewport: Viewport } | null>(null);
  const drawRef = useRef<() => void>(() => undefined);

  const compiled = useMemo<CompiledCurve[]>(
    () =>
      curves.map((curve) => {
        try {
          return { ...curve, fn: compileExpression(curve.expression), error: '' };
        } catch (cause) {
          return {
            ...curve,
            fn: null,
            error: cause instanceof Error ? cause.message : '表达式无效',
          };
        }
      }),
    [curves],
  );

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const width = container.clientWidth;
    if (width <= 0) return;
    const height = Math.max(280, Math.min(620, Math.round(width * 0.62)));
    const devicePixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.round(width * devicePixelRatio);
    canvas.height = Math.round(height * devicePixelRatio);
    const context = canvas.getContext('2d');
    if (!context) return;
    context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    renderPlot(context, width, height, viewport, compiled);
  }, [compiled, viewport]);

  drawRef.current = draw;

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const onResize = () => drawRef.current();
    window.addEventListener('resize', onResize);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      observer = new ResizeObserver(() => drawRef.current());
      observer.observe(containerRef.current);
    }
    let mutationObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(() => drawRef.current());
      mutationObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'data-theme'],
      });
    }
    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
      mutationObserver?.disconnect();
    };
  }, []);

  const updateCurve = (id: number, expression: string) => {
    setCurves((previous) =>
      previous.map((curve) => (curve.id === id ? { ...curve, expression } : curve)),
    );
    setError('');
  };

  const addCurve = () => {
    const id = nextId.current;
    nextId.current += 1;
    setCurves((previous) => [
      ...previous,
      {
        id,
        expression: 'x^2 / 8 - 2',
        color: CURVE_COLORS[previous.length % CURVE_COLORS.length]!,
      },
    ]);
    setError('');
  };

  const removeCurve = (id: number) => {
    setCurves((previous) => (previous.length <= 1 ? previous : previous.filter((curve) => curve.id !== id)));
  };

  const applyPreset = (id: string) => {
    const next = VIEW_PRESETS.find((item) => item.id === id);
    if (!next) return;
    setPreset(id);
    setViewport(next.viewport);
    setError('');
  };

  const resetView = () => {
    setPreset('standard');
    setViewport(DEFAULT_VIEWPORT);
    setError('');
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    dragRef.current = { startX: event.clientX, startY: event.clientY, viewport };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 某些浏览器或测试环境不支持 pointer capture
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dx = ((event.clientX - drag.startX) / rect.width) * (drag.viewport.xMax - drag.viewport.xMin);
    const dy = ((event.clientY - drag.startY) / rect.height) * (drag.viewport.yMax - drag.viewport.yMin);
    setPreset('custom');
    setViewport(panViewport(drag.viewport, -dx, dy));
  };

  const endDrag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    dragRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // 忽略
    }
  };

  // 使用非 passive 的原生 wheel 监听，确保缩放时不会连带滚动页面。
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const fx = (event.clientX - rect.left) / rect.width;
      const fy = (event.clientY - rect.top) / rect.height;
      setPreset('custom');
      setViewport((previous) =>
        zoomViewport(previous, event.deltaY > 0 ? 1.15 : 1 / 1.15, fx, fy),
      );
      setError('');
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  const exportPng = async () => {
    setBusy(true);
    setError('');
    try {
      const canvas = document.createElement('canvas');
      canvas.width = EXPORT_WIDTH;
      canvas.height = EXPORT_HEIGHT;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('当前浏览器不支持 Canvas 导出');
      renderPlot(context, EXPORT_WIDTH, EXPORT_HEIGHT, viewport, compiled);
      const blob = await canvasToBlob(canvas, 'image/png');
      downloadBlob(blob, `function-plot-${Date.now()}.png`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'PNG 导出失败');
    } finally {
      setBusy(false);
    }
  };

  const validCount = compiled.filter((curve) => curve.fn).length;

  return (
    <ToolLayout
      toolId="function-plot"
      title="2D 数学函数图像绘制器"
      description="安全递归下降解析器实时绘制多曲线，支持拖拽平移、滚轮缩放与 PNG 导出"
      runtime="local"
      category="calc"
      icon="LineChart"
      headerActions={
        <Button
          size="sm"
          variant="primary"
          icon={<Download size={14} />}
          disabled={busy || validCount === 0}
          onClick={() => void exportPng()}
        >
          {busy ? '导出中…' : '导出 PNG'}
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="函数曲线" hint={`${validCount} / ${curves.length} 条有效`}>
          <div className="flex flex-col gap-2.5">
            {curves.map((curve) => {
              const item = compiled.find((entry) => entry.id === curve.id);
              return (
                <div key={curve.id} className="flex flex-col gap-1.5">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: curve.color }}
                    />
                    <input
                      type="text"
                      value={curve.expression}
                      aria-label={`函数表达式 ${curve.id}`}
                      spellCheck={false}
                      onChange={(event) => updateCurve(curve.id, event.target.value)}
                      className={`h-9 min-w-0 flex-1 rounded-[var(--radius-control)] border bg-elevated px-2.5 font-mono text-[12px] text-ink outline-none transition-natural focus:border-line-strong ${
                        item?.error ? 'border-accent/50' : 'border-line'
                      }`}
                    />
                    <button
                      type="button"
                      aria-label={`删除函数 ${curve.expression || curve.id}`}
                      disabled={curves.length <= 1}
                      onClick={() => removeCurve(curve.id)}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-soft transition-natural hover:border-line-strong hover:text-ink disabled:pointer-events-none disabled:opacity-40"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  {item?.error && (
                    <p role="alert" className="pl-4 text-[11px] leading-relaxed text-accent">
                      {item.error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <Button size="sm" icon={<Plus size={14} />} onClick={addCurve}>
            添加曲线
          </Button>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            支持 + - * / ^、括号、sin/cos/tan/sqrt/ln/log/exp 等函数与 pi/e 常量；隐式乘法如 2x、2sin(x) 也可识别。
          </p>
        </PanelSection>

        <PanelSection title="视图预设">
          <FluidSegmented
            layoutId="function-plot-preset"
            ariaLabel="视图预设"
            options={VIEW_PRESETS.map((item) => ({ value: item.id, label: item.label }))}
            value={preset}
            onChange={applyPreset}
            compact
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" icon={<RotateCcw size={13} />} onClick={resetView}>
              重置视图
            </Button>
            <span className="font-mono text-[10px] tabular-nums text-ink-faint">
              x [{viewport.xMin.toFixed(2)}, {viewport.xMax.toFixed(2)}]
            </span>
          </div>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            在图像上按住拖拽平移，滚轮以光标为中心缩放；所有计算完全在本地完成。
          </p>
        </PanelSection>

        {error && (
          <div
            role="alert"
            className="rounded-[var(--radius-control)] border border-accent/30 bg-accent-soft px-3 py-2.5 text-[12px] leading-relaxed text-accent"
          >
            {error}
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <section className="surface-card min-w-0 rounded-[var(--radius-card)] p-4">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[13px] font-semibold text-ink">函数图像</h2>
            <div className="flex flex-wrap items-center gap-3">
              {compiled
                .filter((curve) => curve.fn)
                .map((curve) => (
                  <span key={curve.id} className="flex items-center gap-1.5 font-mono text-[10px] text-ink-faint">
                    <span
                      aria-hidden="true"
                      className="h-2 w-4 rounded-full"
                      style={{ backgroundColor: curve.color }}
                    />
                    {curve.expression}
                  </span>
                ))}
              <span className="font-mono text-[10px] tabular-nums text-ink-faint">
                y [{viewport.yMin.toFixed(2)}, {viewport.yMax.toFixed(2)}]
              </span>
            </div>
          </div>
          <div
            ref={containerRef}
            className="darkroom-canvas min-w-0 overflow-hidden rounded-[var(--radius-control)] border border-line"
          >
            <canvas
              ref={canvasRef}
              role="img"
              aria-label="函数图像画布"
              className="block w-full cursor-grab touch-none active:cursor-grabbing"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            />
          </div>
          <p className="mt-2 font-mono text-[10px] tabular-nums text-ink-faint">
            拖拽平移 · 滚轮缩放 · 导出 PNG {EXPORT_WIDTH}×{EXPORT_HEIGHT}
          </p>
        </section>
      </div>
    </ToolLayout>
  );
}
