import { describe, expect, it } from 'vitest';
import {
  computeFrameLayout,
  isOverSafeLimit,
  previewSize,
  SAFE_PIXEL_LIMIT,
  TEMPLATE_IDS,
} from './geometry';

const sizes: [number, number][] = [
  [4000, 3000], // 横图
  [2400, 3600], // 竖图
  [2000, 2000], // 方图
  [8000, 1600], // 超宽图
  [1200, 800],  // 小图
];

describe('5 套模板几何不变量', () => {
  it.each(TEMPLATE_IDS)('%s 在全部宽高比下原图贴图严格 1:1', (template) => {
    for (const [width, height] of sizes) {
      const layout = computeFrameLayout(template, width, height);
      expect(layout.imageW).toBe(width);
      expect(layout.imageH).toBe(height);
      expect(layout.imageX).toBe(layout.padLeft);
      expect(layout.imageY).toBe(layout.padTop);
      expect(layout.outW).toBe(width + layout.padLeft + layout.padRight);
      expect(layout.outH).toBe(height + layout.padTop + layout.padBottom);
      expect(Number.isInteger(layout.outW)).toBe(true);
      expect(Number.isInteger(layout.outH)).toBe(true);
      expect(layout.outW).toBeGreaterThanOrEqual(width);
      expect(layout.outH).toBeGreaterThanOrEqual(height);
      expect(layout.titleFontSize).toBeGreaterThan(0);
      expect(layout.metaFontSize).toBeGreaterThan(0);
    }
  });

  it('边框厚度按短边百分比缩放，不同分辨率视觉比例一致', () => {
    const small = computeFrameLayout('dark-gallery', 1200, 800);
    const large = computeFrameLayout('dark-gallery', 12000, 8000);
    expect(large.padLeft / small.padLeft).toBeCloseTo(10, 1);
    expect(large.padBottom / small.padBottom).toBeCloseTo(10, 1);
    expect(large.titleFontSize / small.titleFontSize).toBeCloseTo(10, 0);
  });

  it('leica-bar 三边无边框，仅底部信息栏', () => {
    const layout = computeFrameLayout('leica-bar', 3000, 2000);
    expect(layout.padLeft).toBe(0);
    expect(layout.padTop).toBe(0);
    expect(layout.padRight).toBe(0);
    expect(layout.padBottom).toBeGreaterThan(0);
    expect(layout.outW).toBe(3000);
  });

  it('预览最长边受限且安全阈值可配置', () => {
    expect(previewSize(8000, 4000)).toEqual({ width: 1600, height: 800 });
    expect(previewSize(1200, 800)).toEqual({ width: 1200, height: 800 });
    expect(isOverSafeLimit(5000, 4000)).toBe(true);
    expect(isOverSafeLimit(5000, 4000, 25_000_000)).toBe(false);
    expect(SAFE_PIXEL_LIMIT).toBe(16_700_000);
  });
});
