/**
 * 九宫格 / 多宫格切图纯几何计算（脱离 DOM 可单测）。
 * 切片矩形位于「源图裁剪区」局部坐标系，严格整数取整、无越界、无缝覆盖。
 */

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SliceRect extends Rect {
  row: number;
  col: number;
  index: number;
}

export interface GridSplitOptions {
  rows: number;
  cols: number;
  /** 是否先居中正方形裁切源图 */
  squareCrop?: boolean;
  /** 导出间距预览的间隙像素（不影响切片源像素） */
  gap?: number;
}

export interface GridSplitPlan {
  /** 源图上的实际裁剪区域 */
  sourceCrop: Rect;
  /** 全部切片矩形（sourceCrop 局部坐标） */
  slices: SliceRect[];
  /** 带间距的预览总尺寸 */
  previewWidth: number;
  previewHeight: number;
  /** 带间距的预览矩形（与 slices 一一对应） */
  previewRects: Rect[];
}

/** 将整数总长分配到 count 段，余数依次分给前几段，保证总和严格等于 total。 */
export function distribute(total: number, count: number): number[] {
  const base = Math.floor(total / count);
  const remainder = total % count;
  return Array.from({ length: count }, (_, index) => base + (index < remainder ? 1 : 0));
}

export function computeGridSlices(
  sourceWidth: number,
  sourceHeight: number,
  options: GridSplitOptions,
): GridSplitPlan {
  const { rows, cols, squareCrop = false, gap = 0 } = options;
  if (!Number.isInteger(rows) || !Number.isInteger(cols) || rows < 1 || rows > 6 || cols < 1 || cols > 6) {
    throw new RangeError('rows / cols 必须为 1–6 的整数');
  }
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth < 1 || sourceHeight < 1) {
    throw new RangeError('源图尺寸必须为正数');
  }
  const safeGap = Math.max(0, Math.round(gap));

  const sourceCrop: Rect = squareCrop
    ? (() => {
        const size = Math.min(Math.floor(sourceWidth), Math.floor(sourceHeight));
        return {
          x: Math.floor((sourceWidth - size) / 2),
          y: Math.floor((sourceHeight - size) / 2),
          width: size,
          height: size,
        };
      })()
    : {
        x: 0,
        y: 0,
        width: Math.floor(sourceWidth),
        height: Math.floor(sourceHeight),
      };

  const widths = distribute(sourceCrop.width, cols);
  const heights = distribute(sourceCrop.height, rows);
  const xs: number[] = [];
  const ys: number[] = [];
  let acc = 0;
  for (const width of widths) {
    xs.push(acc);
    acc += width;
  }
  acc = 0;
  for (const height of heights) {
    ys.push(acc);
    acc += height;
  }

  const slices: SliceRect[] = [];
  const previewRects: Rect[] = [];
  let index = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const slice: SliceRect = {
        x: xs[col]!,
        y: ys[row]!,
        width: widths[col]!,
        height: heights[row]!,
        row,
        col,
        index,
      };
      slices.push(slice);
      previewRects.push({
        x: col * (slice.width + safeGap),
        y: row * (slice.height + safeGap),
        width: slice.width,
        height: slice.height,
      });
      index += 1;
    }
  }

  const previewWidth = widths.reduce((sum, width) => sum + width, 0) + safeGap * (cols - 1);
  const previewHeight = heights.reduce((sum, height) => sum + height, 0) + safeGap * (rows - 1);
  return { sourceCrop, slices, previewWidth, previewHeight, previewRects };
}

export const GRID_PRESETS: readonly { id: string; label: string; rows: number; cols: number }[] = [
  { id: '3x3', label: '3×3 九宫格', rows: 3, cols: 3 },
  { id: '2x2', label: '2×2 四宫格', rows: 2, cols: 2 },
  { id: '3x2', label: '3×2 六宫格', rows: 2, cols: 3 },
  { id: '3x1', label: '3×1 长图三分', rows: 1, cols: 3 },
];
