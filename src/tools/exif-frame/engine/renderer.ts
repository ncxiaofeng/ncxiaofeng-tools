import {
  computeFrameLayout,
  isOverSafeLimit,
  previewSize,
  SAFE_PIXEL_LIMIT,
} from '../templates/geometry';
import { drawFrame } from '../templates/draw';
import { BRAND_LOGOS, logoDataUrl, matchBrandLogo, NO_LOGO } from '../templates/brandLogos';
import type { BrandLogo, DisplayFields, FrameLayout, TemplateId } from '../templates';
import type { RasterImage } from './jpegEncoder';

/**
 * 双通道渲染：预览最长边 <= 1600px；导出使用原始像素，原图严格 1:1 贴图。
 */

export interface FrameCanvas {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  colorSpace: 'display-p3' | 'srgb';
}

export interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

export interface RenderOptions {
  source: CanvasImageSource;
  layout: FrameLayout;
  fields: DisplayFields;
  logo?: CanvasImageSource | null;
  showLogo?: boolean;
  logoColor?: string;
  useP3?: boolean;
}

export interface SafeExportPlan {
  layout: FrameLayout;
  sourceWidth: number;
  sourceHeight: number;
  scale: number;
  overLimit: boolean;
}

/** 优先 OffscreenCanvas，回退 HTMLCanvasElement；P3 上下文失败自动回退 sRGB。 */
export function createFrameCanvas(width: number, height: number, useP3 = false): FrameCanvas {
  let canvas: HTMLCanvasElement | OffscreenCanvas;
  if (typeof OffscreenCanvas !== 'undefined') {
    canvas = new OffscreenCanvas(width, height);
  } else {
    const element = document.createElement('canvas');
    element.width = width;
    element.height = height;
    canvas = element;
  }

  let ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null = null;
  let colorSpace: 'display-p3' | 'srgb' = 'srgb';
  if (useP3) {
    try {
      ctx = canvas.getContext('2d', { colorSpace: 'display-p3' } as CanvasRenderingContext2DSettings) as
        | CanvasRenderingContext2D
        | OffscreenCanvasRenderingContext2D
        | null;
      if (ctx) colorSpace = 'display-p3';
    } catch {
      ctx = null;
    }
  }
  if (!ctx) ctx = canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) throw new Error('当前浏览器不支持 Canvas 2D 上下文');
  return { canvas, ctx, colorSpace };
}

/** 把任意画布内容渲染为完整相框。 */
export function renderFrame(options: RenderOptions): FrameCanvas {
  const { layout } = options;
  const frame = createFrameCanvas(layout.outW, layout.outH, options.useP3);
  drawFrame(frame.ctx, options.source, layout, {
    fields: options.fields,
    logo: options.logo ?? null,
    showLogo: options.showLogo ?? false,
    logoColor: options.logoColor ?? '#111318',
  });
  return frame;
}

/** 预览位图：最长边 <= 1600px，仅用于交互，不参与导出。 */
export function createPreviewSource(
  bitmap: CanvasImageSource,
  origW: number,
  origH: number,
): CanvasImageSource {
  const target = previewSize(origW, origH);
  const preview = createFrameCanvas(target.width, target.height);
  preview.ctx.drawImage(bitmap, 0, 0, target.width, target.height);
  return preview.canvas;
}

/** 从 File 解码原始位图；供导出使用，批量处理结束后需 close()。 */
export async function decodeImage(file: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => bitmap.close(),
    };
  }

  // Safari 旧版本回退：Image + object URL。
  return new Promise<DecodedImage>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      resolve({
        source: image,
        width: image.naturalWidth,
        height: image.naturalHeight,
        close: () => URL.revokeObjectURL(url),
      });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('图片解码失败'));
    };
    image.src = url;
  });
}

/** 读取画布像素，交给 MozJPEG WASM 编码。 */
export function canvasToRaster(frame: FrameCanvas): RasterImage {
  const data = frame.ctx.getImageData(0, 0, frame.canvas.width, frame.canvas.height);
  return { data: data.data, width: data.width, height: data.height };
}

/** PNG 无损通道：从画布直接导出 PNG 字节。 */
export async function canvasToPngBytes(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<Uint8Array> {
  if (typeof OffscreenCanvas !== 'undefined' && canvas instanceof OffscreenCanvas) {
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    return new Uint8Array(await blob.arrayBuffer());
  }
  const blob = await new Promise<Blob>((resolve, reject) => {
    (canvas as HTMLCanvasElement).toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('PNG 编码失败'));
    }, 'image/png');
  });
  return new Uint8Array(await blob.arrayBuffer());
}

/** 加载品牌 SVG 为可绘制位图；无 Logo 或环境不支持时返回 null。 */
export async function loadLogoImage(
  brand: string,
  logoColor: string,
  explicitLogo: string = 'auto',
): Promise<CanvasImageSource | null> {
  if (explicitLogo === NO_LOGO || typeof Image === 'undefined') return null;
  const logo: BrandLogo | null = explicitLogo === 'auto'
    ? matchBrandLogo(brand, '')
    : BRAND_LOGOS.find((item) => item.id === explicitLogo) ?? null;
  if (!logo || !logo.svg) return null;

  return new Promise<CanvasImageSource | null>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = logoDataUrl(logo, logoColor);
  });
}

/** 导出安全计划：超过 16.7MP 时计算可选的安全缩放比例。 */
export function buildSafeExportPlan(
  template: TemplateId,
  origW: number,
  origH: number,
  limit = SAFE_PIXEL_LIMIT,
): SafeExportPlan {
  const layout = computeFrameLayout(template, origW, origH);
  if (!isOverSafeLimit(layout.outW, layout.outH, limit)) {
    return { layout, sourceWidth: origW, sourceHeight: origH, scale: 1, overLimit: false };
  }
  const scale = Math.sqrt(limit / (layout.outW * layout.outH)) * 0.98;
  const sourceWidth = Math.max(1, Math.round(origW * scale));
  const sourceHeight = Math.max(1, Math.round(origH * scale));
  return {
    layout: computeFrameLayout(template, sourceWidth, sourceHeight),
    sourceWidth,
    sourceHeight,
    scale,
    overLimit: true,
  };
}
