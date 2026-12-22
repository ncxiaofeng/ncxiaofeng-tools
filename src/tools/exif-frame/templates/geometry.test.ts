import { describe, expect, it } from 'vitest';
import {
  computeFrameLayout,
  isMobileUserAgent,
  isOverSafeLimit,
  previewSize,
  SAFE_PIXEL_LIMIT,
  shouldShowSafetyNotice,
  TEMPLATE_IDS,
  type FrameLayoutOptions,
} from './geometry';
import { defaultSettings } from '../types';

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

describe('WP-2.1 六套模板与快捷微调', () => {
  it('默认选中 pro-bar-dark，且保留 6 套模板 ID', () => {
    expect(defaultSettings().template).toBe('pro-bar-dark');
    expect(TEMPLATE_IDS).toEqual([
      'pro-bar-dark',
      'pro-bar-light',
      'dark-gallery',
      'classic-white',
      'glass-float',
      'polaroid-film',
    ]);
  });

  it.each(TEMPLATE_IDS)('%s 在 frameScale / fontScale 下原图仍为 1:1 且外框随之缩放', (template) => {
    const base = computeFrameLayout(template, 4000, 3000);
    const options: FrameLayoutOptions = { frameScale: 1.4, fontScale: 1.3 };
    const tweaked = computeFrameLayout(template, 4000, 3000, options);
    expect(tweaked.imageW).toBe(4000);
    expect(tweaked.imageH).toBe(3000);
    expect(tweaked.imageX).toBe(tweaked.padLeft);
    expect(tweaked.imageY).toBe(tweaked.padTop);
    expect(tweaked.titleFontSize).toBeGreaterThan(base.titleFontSize);
    expect(tweaked.cornerRadius).toBeGreaterThanOrEqual(base.cornerRadius);
    if (base.padLeft > 0) expect(tweaked.padLeft).toBeGreaterThan(base.padLeft);
  });

  it.each([
    ['1:1', 1],
    ['4:5', 4 / 5],
    ['3:4', 3 / 4],
  ] as const)('社交画幅 %s 只扩外框，原图零重采样、比例误差 <= 2px', (aspect, expected) => {
    for (const [origW, origH] of sizes) {
      const layout = computeFrameLayout('pro-bar-dark', origW, origH, { aspectRatio: aspect });
      expect(layout.imageW).toBe(origW);
      expect(layout.imageH).toBe(origH);
      expect(layout.imageX).toBe(layout.padLeft);
      expect(layout.imageY).toBe(layout.padTop);
      expect(layout.outW).toBeGreaterThanOrEqual(origW);
      expect(layout.outH).toBeGreaterThanOrEqual(origH);
      expect(Math.abs(layout.outW - expected * layout.outH)).toBeLessThanOrEqual(2);
    }
  });

  it('桌面端 16–24MP 单反原图不再默认告警，移动端与 >50MP 才提示', () => {
    expect(shouldShowSafetyNotice(4928, 3264, false)).toBe(false);
    expect(shouldShowSafetyNotice(6000, 4000, false)).toBe(false);
    expect(shouldShowSafetyNotice(6000, 4000, true)).toBe(true);
    expect(shouldShowSafetyNotice(10000, 6000, false)).toBe(true);
    expect(isMobileUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')).toBe(true);
    expect(isMobileUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe(false);
  });
});
