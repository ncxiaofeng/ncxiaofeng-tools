import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GRID_WIDTH,
  MAX_GRID_WIDTH,
  MIN_GRID_WIDTH,
  PERLER_PALETTE,
  buildPerlerPattern,
  clampGridWidth,
  colorDistance,
  computeGridRows,
  countPerlerColors,
  hexToRgb,
  nearestPaletteColor,
  rgbToHex,
  rgbToLab,
  sampleImageToGrid,
} from './perler';

type RGBA = readonly [number, number, number, number?];

function makePixels(width: number, height: number, colorAt: (x: number, y: number) => RGBA): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a = 255] = colorAt(x, y);
      const offset = (y * width + x) * 4;
      data[offset] = r;
      data[offset + 1] = g;
      data[offset + 2] = b;
      data[offset + 3] = a;
    }
  }
  return data;
}

const RED = PERLER_PALETTE.find((color) => color.code === 'A05')!;
const BLUE = PERLER_PALETTE.find((color) => color.code === 'A08')!;

describe('perler 色板与最近色匹配', () => {
  it('内置不少于 36 色经典色板，色号唯一、HEX 与 RGB 自洽', () => {
    expect(PERLER_PALETTE.length).toBeGreaterThanOrEqual(36);
    const codes = PERLER_PALETTE.map((color) => color.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const color of PERLER_PALETTE) {
      expect(color.code).toMatch(/^[A-Z]\d{2}$/);
      expect(color.name.length).toBeGreaterThan(0);
      expect(color.hex).toMatch(/^#[0-9A-F]{6}$/);
      expect(hexToRgb(color.hex)).toEqual({ r: color.r, g: color.g, b: color.b });
      expect(rgbToHex(color)).toBe(color.hex);
    }
    expect(PERLER_PALETTE.some((color) => color.code === 'A01')).toBe(true);
    expect(PERLER_PALETTE.some((color) => color.code === 'B02')).toBe(true);
  });

  it('精确匹配色板颜色，并对近似色返回感知最近色', () => {
    expect(nearestPaletteColor({ r: 255, g: 255, b: 255 }).code).toBe('A01');
    expect(nearestPaletteColor({ r: 0, g: 0, b: 0 }).code).toBe('C16');
    expect(nearestPaletteColor({ r: RED.r, g: RED.g, b: RED.b }).code).toBe('A05');
    expect(nearestPaletteColor({ r: BLUE.r, g: BLUE.g, b: BLUE.b }).code).toBe('A08');
    expect(nearestPaletteColor({ r: 250, g: 28, b: 31 }).code).toBe('A05');
  });

  it('支持自定义小色板，Lab 色差对称且自身为 0', () => {
    const palette = [{ code: 'X01', name: '红', hex: '#FF0000', r: 255, g: 0, b: 0 }];
    expect(nearestPaletteColor({ r: 240, g: 10, b: 10 }, palette).code).toBe('X01');
    expect(colorDistance(RED, RED)).toBe(0);
    expect(colorDistance(RED, BLUE)).toBeCloseTo(colorDistance(BLUE, RED), 10);
    expect(rgbToLab(RED).l).toBeGreaterThan(rgbToLab(BLUE).l);
    expect(() => nearestPaletteColor({ r: 1, g: 2, b: 3 }, [])).toThrow(/不能为空/);
  });
});

describe('perler 网格采样与颗数统计', () => {
  it('按原图宽高比计算行数并限制非法输入', () => {
    expect(computeGridRows(1000, 500, 29)).toBe(15);
    expect(computeGridRows(1000, 1000, 29)).toBe(29);
    expect(computeGridRows(10, 100, 16)).toBe(160);
    expect(() => computeGridRows(0, 100, 16)).toThrow(/宽高/);
    expect(() => computeGridRows(100, 100, 0)).toThrow(/网格宽度/);
  });

  it('区域平均降采样：左右双色 4×2 图片生成 2×1 图纸', () => {
    const pixels = makePixels(4, 2, (x) => (x < 2 ? [RED.r, RED.g, RED.b] : [BLUE.r, BLUE.g, BLUE.b]));
    const sampled = sampleImageToGrid(pixels, 4, 2, 2);
    expect(sampled).toHaveLength(2);
    expect(sampled[0]).toEqual({ r: RED.r, g: RED.g, b: RED.b });
    expect(sampled[1]).toEqual({ r: BLUE.r, g: BLUE.g, b: BLUE.b });

    const pattern = buildPerlerPattern(pixels, 4, 2, 2);
    expect(pattern.columns).toBe(2);
    expect(pattern.rows).toBe(1);
    expect(pattern.cells.map((cell) => cell.code)).toEqual(['A05', 'A08']);
    expect(pattern.cells).toHaveLength(2);
    expect(pattern.counts.map(({ code, count }) => ({ code, count }))).toEqual([
      { code: 'A05', count: 1 },
      { code: 'A08', count: 1 },
    ]);
  });

  it('统计各色号颗数并按颗数降序排列，总数等于格子数', () => {
    const pixels = makePixels(4, 2, (x) => (x < 3 ? [RED.r, RED.g, RED.b] : [BLUE.r, BLUE.g, BLUE.b]));
    const pattern = buildPerlerPattern(pixels, 4, 2, 4);
    expect(pattern.rows).toBe(2);
    expect(pattern.cells).toHaveLength(8);

    const counts = countPerlerColors(pattern.cells);
    expect(counts[0]).toMatchObject({ code: 'A05', count: 6 });
    expect(counts[1]).toMatchObject({ code: 'A08', count: 2 });
    expect(counts.reduce((sum, entry) => sum + entry.count, 0)).toBe(pattern.cells.length);
  });

  it('透明像素先合成到白底，再匹配到最近色', () => {
    const pixels = makePixels(2, 1, (x) =>
      x === 0 ? [0, 0, 0, 0] : [0, 0, 0, 255],
    );
    const sampled = sampleImageToGrid(pixels, 2, 1, 2);
    expect(sampled[0]).toEqual({ r: 255, g: 255, b: 255 });
    expect(sampled[1]).toEqual({ r: 0, g: 0, b: 0 });
    expect(buildPerlerPattern(pixels, 2, 1, 2).cells.map((cell) => cell.code)).toEqual(['A01', 'C16']);
  });

  it('非法像素输入给出明确错误', () => {
    expect(() => sampleImageToGrid(new Uint8ClampedArray(4), 2, 2, 2)).toThrow(/长度不足/);
    expect(() => sampleImageToGrid(new Uint8ClampedArray(16), 2, 2, 0)).toThrow(/网格宽度/);
  });

  it('网格宽度默认 29 且限制在 16–80', () => {
    expect(DEFAULT_GRID_WIDTH).toBe(29);
    expect(MIN_GRID_WIDTH).toBe(16);
    expect(MAX_GRID_WIDTH).toBe(80);
    expect(clampGridWidth(8)).toBe(16);
    expect(clampGridWidth(120)).toBe(80);
    expect(clampGridWidth(Number.NaN)).toBe(29);
    expect(clampGridWidth(33.6)).toBe(34);
  });
});
