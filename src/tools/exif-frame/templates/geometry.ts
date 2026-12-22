import type { FrameLayout } from './types';

export type TemplateId =
  | 'dark-gallery'
  | 'classic-white'
  | 'leica-bar'
  | 'glass-float'
  | 'polaroid-film';

export const TEMPLATE_IDS: readonly TemplateId[] = [
  'dark-gallery',
  'classic-white',
  'leica-bar',
  'glass-float',
  'polaroid-film',
];

interface BorderRatios {
  left: number;
  top: number;
  right: number;
  bottom: number;
  radius: number;
  title: number;
  meta: number;
}

/** 所有尺寸均按原图短边比例定义，保证 1200px 与 8000px 视觉比例一致。 */
export const TEMPLATE_RATIOS: Record<TemplateId, BorderRatios> = {
  'dark-gallery': { left: 0.045, top: 0.045, right: 0.045, bottom: 0.105, radius: 0, title: 0.026, meta: 0.019 },
  'classic-white': { left: 0.055, top: 0.055, right: 0.055, bottom: 0.13, radius: 0, title: 0.024, meta: 0.018 },
  'leica-bar': { left: 0, top: 0, right: 0, bottom: 0.085, radius: 0, title: 0.026, meta: 0.018 },
  'glass-float': { left: 0.085, top: 0.085, right: 0.085, bottom: 0.085, radius: 0.022, title: 0.024, meta: 0.018 },
  'polaroid-film': { left: 0.06, top: 0.06, right: 0.06, bottom: 0.19, radius: 0.006, title: 0.025, meta: 0.018 },
};

/**
 * 纯几何布局计算：不接触 DOM，供预览、导出与单元测试共用。
 * 不变量：imageX/imageY 为边框厚度，imageW === origW && imageH === origH，
 * outW/outH 为整数像素且 >= 原图尺寸。
 */
export function computeFrameLayout(
  template: TemplateId,
  origW: number,
  origH: number,
): FrameLayout {
  if (!Number.isInteger(origW) || !Number.isInteger(origH) || origW <= 0 || origH <= 0) {
    throw new Error('原图尺寸必须为正整数像素');
  }
  const ratios = TEMPLATE_RATIOS[template];
  if (!ratios) throw new Error(`未知模板：${template}`);

  const shortEdge = Math.min(origW, origH);
  const scale = (ratio: number) => (ratio === 0 ? 0 : Math.max(1, Math.round(shortEdge * ratio)));
  const padLeft = scale(ratios.left);
  const padTop = scale(ratios.top);
  const padRight = scale(ratios.right);
  const padBottom = scale(ratios.bottom);

  return {
    template,
    origW,
    origH,
    outW: origW + padLeft + padRight,
    outH: origH + padTop + padBottom,
    padLeft,
    padTop,
    padRight,
    padBottom,
    imageX: padLeft,
    imageY: padTop,
    imageW: origW,
    imageH: origH,
    shortEdge,
    titleFontSize: Math.max(11, Math.round(shortEdge * ratios.title)),
    metaFontSize: Math.max(9, Math.round(shortEdge * ratios.meta)),
    cornerRadius: Math.round(shortEdge * ratios.radius),
  };
}

/** 预览位图的最长边限制（60fps 实时响应）。 */
export const PREVIEW_MAX_EDGE = 1600;

/** 移动端 / 浏览器画布安全防护阈值（16.7MP）。 */
export const SAFE_PIXEL_LIMIT = 16_700_000;

export function previewSize(origW: number, origH: number): { width: number; height: number } {
  const longest = Math.max(origW, origH);
  if (longest <= PREVIEW_MAX_EDGE) return { width: origW, height: origH };
  const ratio = PREVIEW_MAX_EDGE / longest;
  return {
    width: Math.max(1, Math.round(origW * ratio)),
    height: Math.max(1, Math.round(origH * ratio)),
  };
}

export function isOverSafeLimit(width: number, height: number, limit = SAFE_PIXEL_LIMIT): boolean {
  return width * height > limit;
}
