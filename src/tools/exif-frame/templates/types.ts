import type { TemplateId } from './geometry';

export type { TemplateId };

/** 经过开关 / 覆写后，最终参与绘图的字段。 */
export interface DisplayFields {
  modelLine: string;
  paramsLine: string;
  lensLine: string;
  dateLine: string;
  signature: string;
  location: string;
  brand: string;
  /** 原始厂商名（如 NIKON CORPORATION），无镜头名时作为专业底栏副行。 */
  rawMake: string;
}

/** 解码后的官方 SVG 品牌标，携带真实宽高比以保证零变形绘制。 */
export interface LoadedLogo {
  source: CanvasImageSource;
  width: number;
  height: number;
  aspectRatio: number;
}

export interface FrameLayout {
  template: TemplateId;
  origW: number;
  origH: number;
  outW: number;
  outH: number;
  padLeft: number;
  padTop: number;
  padRight: number;
  padBottom: number;
  /** 原图贴图矩形，恒等于 (origW, origH) —— 零重采样红线 */
  imageX: number;
  imageY: number;
  imageW: number;
  imageH: number;
  shortEdge: number;
  titleFontSize: number;
  metaFontSize: number;
  cornerRadius: number;
  frameScale: number;
  fontScale: number;
  /** 目标社交画幅；null 表示保持原比例。 */
  targetAspect: number | null;
}

export type Canvas2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface TemplateDrawOptions {
  fields: DisplayFields;
  logo?: LoadedLogo | null;
  showLogo: boolean;
  logoColor: string;
}
