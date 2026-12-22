/**
 * 多图横竖拼接的纯几何计算（脱离 DOM 可单测）。
 * 输出整数像素画布总尺寸与每张图的精确绘制位置，保证 1:1 高清导出且无重叠/越界。
 */

export type StitchDirection = 'vertical' | 'horizontal';
/** uniform：竖向统一宽 / 横向统一高（等比缩放）；original：保持原始尺寸。 */
export type StitchAlign = 'uniform' | 'original';
export type StitchAlignment = 'start' | 'center' | 'end';
export type StitchBackground = 'transparent' | 'white' | 'black';

export interface StitchInput {
  width: number;
  height: number;
}

export interface StitchOptions {
  direction: StitchDirection;
  align: StitchAlign;
  gap?: number;
  alignment?: StitchAlignment;
}

export interface StitchPlacement extends StitchInput {
  index: number;
  x: number;
  y: number;
}

export interface StitchLayout {
  width: number;
  height: number;
  placements: StitchPlacement[];
}

export const BACKGROUND_COLORS: Record<StitchBackground, string> = {
  transparent: 'rgba(0,0,0,0)',
  white: '#FFFFFF',
  black: '#000000',
};

function offsetFor(total: number, item: number, alignment: StitchAlignment): number {
  if (alignment === 'start') return 0;
  if (alignment === 'end') return total - item;
  return Math.floor((total - item) / 2);
}

export function computeStitchLayout(
  inputs: readonly StitchInput[],
  options: StitchOptions,
): StitchLayout {
  const gap = Math.max(0, Math.round(options.gap ?? 0));
  const alignment = options.alignment ?? 'center';
  if (inputs.length === 0) return { width: 0, height: 0, placements: [] };

  const sizes = inputs.map((input) => ({
    width: Math.max(1, Math.round(input.width)),
    height: Math.max(1, Math.round(input.height)),
  }));

  let scaled: StitchInput[];
  if (options.align === 'uniform' && options.direction === 'vertical') {
    const targetWidth = Math.max(...sizes.map((size) => size.width));
    scaled = sizes.map((size) => ({
      width: targetWidth,
      height: Math.max(1, Math.round((size.height * targetWidth) / size.width)),
    }));
  } else if (options.align === 'uniform' && options.direction === 'horizontal') {
    const targetHeight = Math.max(...sizes.map((size) => size.height));
    scaled = sizes.map((size) => ({
      width: Math.max(1, Math.round((size.width * targetHeight) / size.height)),
      height: targetHeight,
    }));
  } else {
    scaled = sizes;
  }

  const isVertical = options.direction === 'vertical';
  const mainTotal = scaled.reduce((sum, size) => sum + (isVertical ? size.height : size.width), 0);
  const crossMax = Math.max(...scaled.map((size) => (isVertical ? size.width : size.height)));
  const width = isVertical ? crossMax : mainTotal + gap * (scaled.length - 1);
  const height = isVertical ? mainTotal + gap * (scaled.length - 1) : crossMax;

  let cursor = 0;
  const placements = scaled.map((size, index) => {
    const placement: StitchPlacement = isVertical
      ? {
          index,
          x: offsetFor(width, size.width, alignment),
          y: cursor,
          width: size.width,
          height: size.height,
        }
      : {
          index,
          x: cursor,
          y: offsetFor(height, size.height, alignment),
          width: size.width,
          height: size.height,
        };
    cursor += (isVertical ? size.height : size.width) + gap;
    return placement;
  });

  return { width, height, placements };
}
