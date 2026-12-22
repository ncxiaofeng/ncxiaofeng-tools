import { describe, expect, it } from 'vitest';
import { computeStitchLayout } from './layout';

const inputs = [
  { width: 1000, height: 600 },
  { width: 800, height: 800 },
  { width: 1200, height: 400 },
];

describe('image-stitch 横竖拼接几何计算', () => {
  it('竖向长图 · 统一宽：等比缩放、总高度正确、无重叠', () => {
    const layout = computeStitchLayout(inputs, { direction: 'vertical', align: 'uniform', gap: 20 });
    expect(layout.width).toBe(1200);
    expect(layout.placements.map((p) => p.width)).toEqual([1200, 1200, 1200]);
    expect(layout.placements.map((p) => p.height)).toEqual([720, 1200, 400]);
    expect(layout.height).toBe(720 + 1200 + 400 + 40);
    expect(layout.placements[0]!.y).toBe(0);
    expect(layout.placements[1]!.y).toBe(740);
    expect(layout.placements[2]!.y).toBe(1960);
    for (const p of layout.placements) {
      expect(p.x).toBe(0);
      expect(p.x + p.width).toBeLessThanOrEqual(layout.width);
      expect(p.y + p.height).toBeLessThanOrEqual(layout.height);
    }
  });

  it('横向全景 · 统一高：等比缩放、总宽度正确', () => {
    const layout = computeStitchLayout(inputs, { direction: 'horizontal', align: 'uniform', gap: 10 });
    expect(layout.height).toBe(800);
    expect(layout.placements.map((p) => p.height)).toEqual([800, 800, 800]);
    expect(layout.placements.map((p) => p.width)).toEqual([1333, 800, 2400]);
    expect(layout.width).toBe(1333 + 800 + 2400 + 20);
    expect(layout.placements[1]!.x).toBe(1343);
    expect(layout.placements[2]!.x).toBe(2153);
  });

  it('保持原始尺寸 + 居中/左/右对齐与间距', () => {
    const center = computeStitchLayout(inputs, {
      direction: 'vertical',
      align: 'original',
      gap: 0,
      alignment: 'center',
    });
    expect(center.width).toBe(1200);
    expect(center.height).toBe(1800);
    expect(center.placements.map((p) => p.x)).toEqual([100, 200, 0]);

    const end = computeStitchLayout(inputs, {
      direction: 'vertical',
      align: 'original',
      gap: 0,
      alignment: 'end',
    });
    expect(end.placements.map((p) => p.x)).toEqual([200, 400, 0]);

    const start = computeStitchLayout(inputs, {
      direction: 'horizontal',
      align: 'original',
      gap: 5,
      alignment: 'start',
    });
    expect(start.width).toBe(1000 + 800 + 1200 + 10);
    expect(start.height).toBe(800);
    expect(start.placements.map((p) => p.y)).toEqual([0, 0, 0]);
  });

  it('空输入与单张输入安全处理', () => {
    expect(computeStitchLayout([], { direction: 'vertical', align: 'uniform' })).toEqual({
      width: 0,
      height: 0,
      placements: [],
    });
    const single = computeStitchLayout([{ width: 640, height: 480 }], {
      direction: 'horizontal',
      align: 'uniform',
      gap: 50,
    });
    expect(single).toEqual({
      width: 640,
      height: 480,
      placements: [{ index: 0, x: 0, y: 0, width: 640, height: 480 }],
    });
  });
});
