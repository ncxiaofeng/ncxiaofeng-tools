/** 2D 函数图像视图（平移/缩放/刻度）纯数学工具，便于脱离 DOM 单测。 */

export interface Viewport {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface ViewPreset {
  id: string;
  label: string;
  viewport: Viewport;
}

export const VIEW_PRESETS: readonly ViewPreset[] = [
  { id: 'standard', label: '标准', viewport: { xMin: -10, xMax: 10, yMin: -6, yMax: 6 } },
  {
    id: 'trig',
    label: '三角函数',
    viewport: { xMin: -Math.PI * 2, xMax: Math.PI * 2, yMin: -2, yMax: 2 },
  },
  { id: 'wide', label: '广域', viewport: { xMin: -30, xMax: 30, yMin: -15, yMax: 15 } },
] as const;

export const DEFAULT_VIEWPORT: Viewport = VIEW_PRESETS[0]!.viewport;

const MIN_SPAN = 1e-9;
const MAX_SPAN = 1e9;

export const positiveModulo = (value: number, modulo: number): number => ((value % modulo) + modulo) % modulo;

/** 选取 1/2/5 × 10^n 的“好看”刻度间隔。 */
export function niceStep(range: number, targetTicks = 8): number {
  if (!Number.isFinite(range) || range <= 0) return 0.1;
  const raw = range / Math.max(1, targetTicks);
  const exponent = Math.floor(Math.log10(raw));
  const fraction = raw / 10 ** exponent;
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return niceFraction * 10 ** exponent;
}

export function buildTicks(min: number, max: number, targetTicks = 8): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return [];
  const step = niceStep(max - min, targetTicks);
  const first = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let value = first, guard = 0; value <= max + step * 1e-9 && guard < 2000; value += step, guard += 1) {
    ticks.push(Math.abs(value) < step * 1e-9 ? 0 : value);
  }
  return ticks;
}

/** 限制视口跨度，避免缩放到数值不稳定或无限范围。 */
export function clampViewport(viewport: Viewport): Viewport {
  const spanX = Math.min(MAX_SPAN, Math.max(MIN_SPAN, Math.abs(viewport.xMax - viewport.xMin)));
  const spanY = Math.min(MAX_SPAN, Math.max(MIN_SPAN, Math.abs(viewport.yMax - viewport.yMin)));
  const centerX = (viewport.xMin + viewport.xMax) / 2;
  const centerY = (viewport.yMin + viewport.yMax) / 2;
  return {
    xMin: centerX - spanX / 2,
    xMax: centerX + spanX / 2,
    yMin: centerY - spanY / 2,
    yMax: centerY + spanY / 2,
  };
}

/**
 * 以视口内相对位置 (fx, fy) 为锚点缩放；factor > 1 为缩小（范围放大），
 * factor < 1 为放大。fx 从左到右 0→1，fy 从上到下 0→1。
 */
export function zoomViewport(viewport: Viewport, factor: number, fx: number, fy: number): Viewport {
  if (!Number.isFinite(factor) || factor <= 0) return viewport;
  const clampedFx = Math.min(1, Math.max(0, fx));
  const clampedFy = Math.min(1, Math.max(0, fy));
  const spanX = viewport.xMax - viewport.xMin;
  const spanY = viewport.yMax - viewport.yMin;
  const anchorX = viewport.xMin + clampedFx * spanX;
  const anchorY = viewport.yMax - clampedFy * spanY;
  const nextSpanX = spanX * factor;
  const nextSpanY = spanY * factor;
  return clampViewport({
    xMin: anchorX - clampedFx * nextSpanX,
    xMax: anchorX + (1 - clampedFx) * nextSpanX,
    yMin: anchorY - (1 - clampedFy) * nextSpanY,
    yMax: anchorY + clampedFy * nextSpanY,
  });
}

/** 按世界坐标增量平移视口（dx 向右为正；dy 向上为正）。 */
export function panViewport(viewport: Viewport, dx: number, dy: number): Viewport {
  return {
    xMin: viewport.xMin + dx,
    xMax: viewport.xMax + dx,
    yMin: viewport.yMin + dy,
    yMax: viewport.yMax + dy,
  };
}

export function worldToScreen(
  viewport: Viewport,
  width: number,
  height: number,
  x: number,
  y: number,
): { px: number; py: number } {
  return {
    px: ((x - viewport.xMin) / (viewport.xMax - viewport.xMin)) * width,
    py: ((viewport.yMax - y) / (viewport.yMax - viewport.yMin)) * height,
  };
}
