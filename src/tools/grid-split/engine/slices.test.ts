import { describe, expect, it } from 'vitest';
import { computeGridSlices, distribute } from './slices';

describe('grid-split 切片几何计算', () => {
  it('distribute 分配余数且总和严格相等', () => {
    expect(distribute(100, 3)).toEqual([34, 33, 33]);
    expect(distribute(10, 4)).toEqual([3, 3, 2, 2]);
    expect(distribute(9, 3)).toEqual([3, 3, 3]);
    expect(distribute(1, 6)).toEqual([1, 0, 0, 0, 0, 0]);
  });

  it.each([
    [3000, 2000, 3, 3, false],
    [1001, 777, 2, 3, false],
    [1080, 1920, 6, 4, false],
    [4000, 3000, 3, 3, true],
    [500, 1200, 2, 2, true],
    [3, 3, 3, 3, false],
  ])('源图 %dx%d %dx%d squareCrop=%s：无越界、无缝覆盖、整数取整准确', (w, h, rows, cols, squareCrop) => {
    const plan = computeGridSlices(w, h, { rows, cols, squareCrop });
    expect(plan.slices).toHaveLength(rows * cols);
    expect(plan.sourceCrop.width + plan.sourceCrop.x).toBeLessThanOrEqual(w);
    expect(plan.sourceCrop.height + plan.sourceCrop.y).toBeLessThanOrEqual(h);

    for (const slice of plan.slices) {
      expect(Number.isInteger(slice.x)).toBe(true);
      expect(Number.isInteger(slice.y)).toBe(true);
      expect(Number.isInteger(slice.width)).toBe(true);
      expect(Number.isInteger(slice.height)).toBe(true);
      expect(slice.width).toBeGreaterThan(0);
      expect(slice.height).toBeGreaterThan(0);
      expect(slice.x).toBeGreaterThanOrEqual(0);
      expect(slice.y).toBeGreaterThanOrEqual(0);
      expect(slice.x + slice.width).toBeLessThanOrEqual(plan.sourceCrop.width);
      expect(slice.y + slice.height).toBeLessThanOrEqual(plan.sourceCrop.height);
    }

    // 网格无缝铺满：相邻边缘精确衔接
    const byRow = new Map<number, typeof plan.slices>();
    for (const slice of plan.slices) {
      const list = byRow.get(slice.row) ?? [];
      list.push(slice);
      byRow.set(slice.row, list);
    }
    expect(byRow.size).toBe(rows);
    for (let row = 0; row < rows; row += 1) {
      const cells = byRow.get(row)!.sort((a, b) => a.col - b.col);
      expect(cells).toHaveLength(cols);
      expect(cells[0]!.x).toBe(0);
      for (let col = 1; col < cols; col += 1) {
        expect(cells[col]!.x).toBe(cells[col - 1]!.x + cells[col - 1]!.width);
      }
      expect(cells[cols - 1]!.x + cells[cols - 1]!.width).toBe(plan.sourceCrop.width);
    }

    const totalArea = plan.slices.reduce((sum, slice) => sum + slice.width * slice.height, 0);
    expect(totalArea).toBe(plan.sourceCrop.width * plan.sourceCrop.height);
  });

  it('居中正方形裁切准确', () => {
    const plan = computeGridSlices(4000, 3000, { rows: 3, cols: 3, squareCrop: true });
    expect(plan.sourceCrop).toEqual({ x: 500, y: 0, width: 3000, height: 3000 });
    expect(plan.slices.every((s) => s.width === 1000 && s.height === 1000)).toBe(true);
  });

  it('间距预览尺寸与位置正确且不影响源切片', () => {
    const plan = computeGridSlices(900, 600, { rows: 2, cols: 3, gap: 12 });
    expect(plan.previewWidth).toBe(900 + 24);
    expect(plan.previewHeight).toBe(600 + 12);
    expect(plan.previewRects[0]).toEqual({ x: 0, y: 0, width: 300, height: 300 });
    expect(plan.previewRects[1]).toEqual({ x: 312, y: 0, width: 300, height: 300 });
    expect(plan.previewRects[3]).toEqual({ x: 0, y: 312, width: 300, height: 300 });
  });

  it('非法行列范围抛出 RangeError', () => {
    expect(() => computeGridSlices(100, 100, { rows: 0, cols: 3 })).toThrow(RangeError);
    expect(() => computeGridSlices(100, 100, { rows: 7, cols: 3 })).toThrow(RangeError);
    expect(() => computeGridSlices(100, 100, { rows: 3, cols: 0 })).toThrow(RangeError);
  });
});
