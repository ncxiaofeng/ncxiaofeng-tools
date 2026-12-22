import { describe, expect, it } from 'vitest';
import { clampCrop, filterCss, fitCropToRatio, orientedSize } from './render';

describe('image-editor 裁剪与变换纯逻辑', () => {
  it('旋转 90/270 度互换宽高，0/180 保持', () => {
    expect(orientedSize(4000, 3000, 0)).toEqual({ width: 4000, height: 3000 });
    expect(orientedSize(4000, 3000, 90)).toEqual({ width: 3000, height: 4000 });
    expect(orientedSize(4000, 3000, 180)).toEqual({ width: 4000, height: 3000 });
    expect(orientedSize(4000, 3000, 270)).toEqual({ width: 3000, height: 4000 });
  });

  it('滤镜 CSS 包含全部 5 个滑块参数', () => {
    expect(filterCss({ brightness: 110, contrast: 95, saturate: 120, grayscale: 20, sepia: 35 })).toBe(
      'brightness(110%) contrast(95%) saturate(120%) grayscale(20%) sepia(35%)',
    );
  });

  it('预设比例居中裁剪且不越界', () => {
    expect(fitCropToRatio(4000, 3000, 1)).toEqual({ x: 500, y: 0, width: 3000, height: 3000 });
    expect(fitCropToRatio(4000, 3000, 16 / 9)).toEqual({ x: 0, y: 375, width: 4000, height: 2250 });
    expect(fitCropToRatio(4000, 3000, 3 / 4)).toEqual({ x: 875, y: 0, width: 2250, height: 3000 });
    expect(fitCropToRatio(4000, 3000, null)).toEqual({ x: 0, y: 0, width: 4000, height: 3000 });
  });

  it('clampCrop 保证在画布内且遵守锁定比例', () => {
    expect(clampCrop({ x: -100, y: -50, width: 9999, height: 9999 }, 1000, 800, null)).toEqual({
      x: 0, y: 0, width: 1000, height: 800,
    });
    const square = clampCrop({ x: 2500, y: 100, width: 4000, height: 4000 }, 3000, 3000, 1);
    expect(square.x + square.width).toBeLessThanOrEqual(3000);
    expect(square.y + square.height).toBeLessThanOrEqual(3000);
    expect(Math.abs(square.width - square.height)).toBeLessThanOrEqual(1);
  });
});
