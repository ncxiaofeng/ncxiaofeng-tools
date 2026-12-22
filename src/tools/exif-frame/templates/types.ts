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
}

export type Canvas2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface TemplateDrawOptions {
  fields: DisplayFields;
  logo?: CanvasImageSource | null;
  showLogo: boolean;
  logoColor: string;
}
