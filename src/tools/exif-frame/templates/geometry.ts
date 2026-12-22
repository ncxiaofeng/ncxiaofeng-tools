import type { SocialAspect } from '../types';
import type { FrameLayout } from './types';

export type TemplateId =
  | 'pro-bar-dark'
  | 'pro-bar-light'
  | 'dark-gallery'
  | 'classic-white'
  | 'glass-float'
  | 'polaroid-film'
  /** 兼容 WP-2 的旧 ID（pro-bar-light 的轻量版），仍可渲染但不在新版选择器中展示。 */
  | 'leica-bar';

/** WP-2.1 的 6 套高定模板；旧 ID 保留在 TEMPLATE_RATIOS / TEMPLATE_DRAWERS 中兼容。 */
export const TEMPLATE_IDS: readonly TemplateId[] = [
  'pro-bar-dark',
  'pro-bar-light',
  'dark-gallery',
  'classic-white',
  'glass-float',
  'polaroid-film',
];

interface BorderRatios {
  left: number;
  top: number;
  right: number;
  bottom: number;
  radius: number;
  /** 左主行 / 居中主行字号（短边占比） */
  title: number;
  /** 左副行字号（短边占比），兼容旧 metaFontSize */
  meta: number;
  /** 右侧参数主行字号（短边占比） */
  param: number;
  /** 右侧日期副行字号（短边占比） */
  date: number;
}

/** 所有尺寸均按原图短边比例定义，保证 1200px 与 8000px 视觉比例一致。 */
export const TEMPLATE_RATIOS: Record<TemplateId, BorderRatios> = {
  'pro-bar-dark': { left: 0, top: 0, right: 0, bottom: 0.125, radius: 0, title: 0.030, meta: 0.020, param: 0.024, date: 0.019 },
  'pro-bar-light': { left: 0, top: 0, right: 0, bottom: 0.125, radius: 0, title: 0.030, meta: 0.020, param: 0.024, date: 0.019 },
  'dark-gallery': { left: 0.04, top: 0.04, right: 0.04, bottom: 0.16, radius: 0, title: 0.028, meta: 0.021, param: 0.021, date: 0.021 },
  'classic-white': { left: 0.055, top: 0.055, right: 0.055, bottom: 0.13, radius: 0, title: 0.030, meta: 0.020, param: 0.024, date: 0.019 },
  'leica-bar': { left: 0, top: 0, right: 0, bottom: 0.085, radius: 0, title: 0.026, meta: 0.018, param: 0.018, date: 0.018 },
  'glass-float': { left: 0.085, top: 0.085, right: 0.085, bottom: 0.085, radius: 0.022, title: 0.024, meta: 0.018, param: 0.018, date: 0.018 },
  'polaroid-film': { left: 0.06, top: 0.06, right: 0.06, bottom: 0.19, radius: 0.006, title: 0.025, meta: 0.018, param: 0.018, date: 0.018 },
};

export interface FrameLayoutOptions {
  /** 留白 / 边框比例，0.6 – 1.6，默认 1。只作用外框，不作用原图。 */
  frameScale?: number;
  /** 字号缩放，0.75 – 1.35，默认 1。 */
  fontScale?: number;
  /** 社交画幅扩展，默认 original。 */
  aspectRatio?: SocialAspect;
}

const ASPECT_FRACTIONS: Record<Exclude<SocialAspect, 'original'>, readonly [number, number]> = {
  '1:1': [1, 1],
  '4:5': [4, 5],
  '3:4': [3, 4],
};

export function clampLayoutOption(value: number | undefined, min: number, max: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(max, Math.max(min, value as number));
}

/**
 * 纯几何布局计算：不接触 DOM，供预览、导出与单元测试共用。
 * 不变量：imageX/imageY 为边框厚度，imageW === origW && imageH === origH，
 * outW/outH 为整数像素且 >= 原图尺寸。社交画幅只增加外框，不裁切/重采样原图。
 */
export function computeFrameLayout(
  template: TemplateId,
  origW: number,
  origH: number,
  options: FrameLayoutOptions = {},
): FrameLayout {
  if (!Number.isInteger(origW) || !Number.isInteger(origH) || origW <= 0 || origH <= 0) {
    throw new Error('原图尺寸必须为正整数像素');
  }
  const ratios = TEMPLATE_RATIOS[template];
  if (!ratios) throw new Error(`未知模板：${template}`);

  const shortEdge = Math.min(origW, origH);
  const frameScale = clampLayoutOption(options.frameScale, 0.6, 1.6);
  const fontScale = clampLayoutOption(options.fontScale, 0.75, 1.35);
  const scale = (ratio: number) => (ratio === 0 ? 0 : Math.max(1, Math.round(shortEdge * ratio * frameScale)));

  let padLeft = scale(ratios.left);
  let padTop = scale(ratios.top);
  let padRight = scale(ratios.right);
  let padBottom = scale(ratios.bottom);
  let outW = origW + padLeft + padRight;
  let outH = origH + padTop + padBottom;

  const aspect = options.aspectRatio ?? 'original';
  let targetRatio: number | null = null;
  if (aspect !== 'original') {
    const [num, den] = ASPECT_FRACTIONS[aspect];
    targetRatio = num / den;
    // 目标画幅比当前更宽 -> 左右补边；更高 -> 上下补边。原图矩形保持不动。
    if (outW * den < outH * num) {
      const targetW = Math.ceil((outH * num) / den);
      const extra = Math.max(0, targetW - outW);
      padLeft += Math.floor(extra / 2);
      padRight += extra - Math.floor(extra / 2);
      outW = origW + padLeft + padRight;
    } else {
      const targetH = Math.ceil((outW * den) / num);
      const extra = Math.max(0, targetH - outH);
      padTop += Math.floor(extra / 2);
      padBottom += extra - Math.floor(extra / 2);
      outH = origH + padTop + padBottom;
    }
  }

  return {
    template,
    origW,
    origH,
    outW,
    outH,
    padLeft,
    padTop,
    padRight,
    padBottom,
    imageX: padLeft,
    imageY: padTop,
    imageW: origW,
    imageH: origH,
    shortEdge,
    titleFontSize: Math.max(11, Math.round(shortEdge * ratios.title * fontScale)),
    metaFontSize: Math.max(9, Math.round(shortEdge * ratios.meta * fontScale)),
    subFontSize: Math.max(9, Math.round(shortEdge * ratios.meta * fontScale)),
    paramFontSize: Math.max(9, Math.round(shortEdge * ratios.param * fontScale)),
    dateFontSize: Math.max(9, Math.round(shortEdge * ratios.date * fontScale)),
    cornerRadius: Math.round(shortEdge * ratios.radius * frameScale),
    frameScale,
    fontScale,
    targetAspect: targetRatio,
  };
}

/** 预览位图的最长边限制（60fps 实时响应）。 */
export const PREVIEW_MAX_EDGE = 1600;

/** 导出安全缩放阈值（16.7MP），仍可在「导出」Tab 中手动启用。 */
export const SAFE_PIXEL_LIMIT = 16_700_000;

/** 桌面端默认不提示；仅移动端或输出 > 50MP 时默认提示。 */
export const DESKTOP_NOTICE_LIMIT = 50_000_000;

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

/** 是否默认展示温和的安全提示条（桌面端 16–24MP 单反原图保持安静）。 */
export function shouldShowSafetyNotice(
  width: number,
  height: number,
  isMobile: boolean,
): boolean {
  return isMobile
    ? width * height > SAFE_PIXEL_LIMIT
    : width * height > DESKTOP_NOTICE_LIMIT;
}

/** 移动端探测：供 UI 决定默认提示策略，纯函数方便单测。 */
export function isMobileUserAgent(userAgent: string): boolean {
  return /android|iphone|ipad|ipod|mobile|windows phone/i.test(userAgent);
}
