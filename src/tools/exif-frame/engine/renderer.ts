import {
  computeFrameLayout,
  isOverSafeLimit,
  previewSize,
  SAFE_PIXEL_LIMIT,
  type FrameLayoutOptions,
} from '../templates/geometry';
import { drawFrame } from '../templates/draw';
import { findBrandLogo, matchBrandLogo, resolveLogoUrl } from '../templates/brandLogos';
import type { DisplayFields, LoadedLogo, TemplateId } from '../templates';
import type { LogoMode } from '../types';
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
  layout: ReturnType<typeof computeFrameLayout>;
  fields: DisplayFields;
  logo?: LoadedLogo | null;
  showLogo?: boolean;
  logoColor?: string;
  useP3?: boolean;
}

export interface SafeExportPlan {
  layout: ReturnType<typeof computeFrameLayout>;
  sourceWidth: number;
  sourceHeight: number;
  scale: number;
  overLimit: boolean;
}

export interface NormalizedSvg {
  /** 归一化后的 SVG 文本（根元素一定带数值 width / height）。 */
  svg: string;
  width: number;
  height: number;
  /** 来自 viewBox 的精确宽高比（注入的整数宽高只用于解码）。 */
  aspectRatio: number;
}

const NUMERIC_SIZE = /^[+-]?\d+(?:\.\d+)?$/;

function readAttribute(root: string, name: string): string | null {
  const match = root.match(new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, 'i'));
  return match ? match[2]!.trim() : null;
}

function readNumericAttribute(root: string, name: string): number | null {
  const raw = readAttribute(root, name);
  if (raw === null || !NUMERIC_SIZE.test(raw)) return null;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : null;
}

/**
 * 纯函数：读取根 <svg> 的 viewBox，若缺少显式数值 width / height，
 * 则注入与 viewBox 一致的整数尺寸，避免出现「浏览器 drawImage 空白 / 变形」。
 */
export function ensureSvgDimensions(svgText: string): NormalizedSvg {
  const rootMatch = svgText.match(/<svg\b[^>]*>/i);
  if (!rootMatch) throw new Error('SVG 根元素缺失');
  const root = rootMatch[0];

  const viewBox = readAttribute(root, 'viewBox');
  let vbW = NaN;
  let vbH = NaN;
  if (viewBox) {
    const parts = viewBox.split(/[\s,]+/).map(Number);
    if (parts.length >= 4 && parts.slice(0, 4).every((n) => Number.isFinite(n))) {
      vbW = parts[2]!;
      vbH = parts[3]!;
    }
  }

  const explicitW = readNumericAttribute(root, 'width');
  const explicitH = readNumericAttribute(root, 'height');
  const fallbackW = explicitW ?? vbW;
  const fallbackH = explicitH ?? vbH;
  if (!(fallbackW > 0 && fallbackH > 0)) {
    throw new Error('SVG 缺少可用的 viewBox 或显式宽高');
  }

  let svg = svgText;
  if (explicitW === null || explicitH === null) {
    const intW = Math.max(1, Math.round(vbW > 0 ? vbW : fallbackW));
    const intH = Math.max(1, Math.round(vbH > 0 ? vbH : fallbackH));
    const selfClosing = root.trimEnd().endsWith('/>');
    const close = selfClosing ? '/>' : '>';
    const body = root.slice(0, root.lastIndexOf(close));
    let patched = body;
    if (explicitW === null) patched += ` width="${intW}"`;
    if (explicitH === null) patched += ` height="${intH}"`;
    patched += close;
    svg = svgText.replace(root, patched);
  }

  return {
    svg,
    width: fallbackW,
    height: fallbackH,
    aspectRatio: vbW > 0 && vbH > 0 ? vbW / vbH : fallbackW / fallbackH,
  };
}

/** 按 URL 缓存解码结果，避免批量导出时重复 fetch / decode 同一官方 SVG。 */
const logoCache = new Map<string, Promise<LoadedLogo | null>>();

export function clearLogoCache(): void {
  logoCache.clear();
}

/** 读取官方 SVG 文本 → 归一化尺寸 → 解码为可绘制位图，按 URL 缓存。 */
export async function loadSvgLogo(url: string): Promise<LoadedLogo | null> {
  const cached = logoCache.get(url);
  if (cached) return cached;

  const task = (async (): Promise<LoadedLogo | null> => {
    try {
      const response = await fetch(url);
      if (!response.ok) return null;
      const normalized = ensureSvgDimensions(await response.text());
      const blob = new Blob([normalized.svg], { type: 'image/svg+xml;charset=utf-8' });
      const objectUrl = URL.createObjectURL(blob);
      try {
        const image = await new Promise<HTMLImageElement>((resolve, reject) => {
          const element = new Image();
          element.onload = () => resolve(element);
          element.onerror = () => reject(new Error('品牌 SVG 解码失败'));
          element.src = objectUrl;
        });
        // 严格按解码后的真实宽高比绘制，杜绝压扁或与文字重叠。
        const width = image.naturalWidth || normalized.width;
        const height = image.naturalHeight || normalized.height;
        return { source: image, width, height, aspectRatio: width / height };
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch {
      return null;
    }
  })();

  logoCache.set(url, task);
  return task;
}

/** 按品牌 / 模式 / 模板底色选择官方 SVG 并加载。 */
export async function loadLogoImage(
  brand: string,
  mode: LogoMode,
  explicitLogo: string,
  darkBackground: boolean,
): Promise<LoadedLogo | null> {
  if (mode === 'none') return null;
  const logo = explicitLogo === 'auto' ? matchBrandLogo(brand, '') : findBrandLogo(explicitLogo);
  if (!logo) return null;
  const url = resolveLogoUrl(logo, mode, darkBackground);
  return url ? loadSvgLogo(url) : null;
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

/** 导出安全计划：超过 16.7MP 时计算可选的安全缩放比例。 */
export function buildSafeExportPlan(
  template: TemplateId,
  origW: number,
  origH: number,
  limit = SAFE_PIXEL_LIMIT,
  options: FrameLayoutOptions = {},
): SafeExportPlan {
  const layout = computeFrameLayout(template, origW, origH, options);
  if (!isOverSafeLimit(layout.outW, layout.outH, limit)) {
    return { layout, sourceWidth: origW, sourceHeight: origH, scale: 1, overLimit: false };
  }
  const scale = Math.sqrt(limit / (layout.outW * layout.outH)) * 0.98;
  const sourceWidth = Math.max(1, Math.round(origW * scale));
  const sourceHeight = Math.max(1, Math.round(origH * scale));
  return {
    layout: computeFrameLayout(template, sourceWidth, sourceHeight, options),
    sourceWidth,
    sourceHeight,
    scale,
    overLimit: true,
  };
}
