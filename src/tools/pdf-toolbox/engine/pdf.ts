import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFImage } from 'pdf-lib';

export const A4_SIZE = { width: 595.28, height: 841.89 } as const;
export const A4_MARGIN = 24;

export type ImageToPdfLayout = 'a4' | 'original';

export interface PdfImageInput {
  bytes: Uint8Array;
  /** 可选的原始 MIME；实际编码始终通过文件魔数判定。 */
  mimeType?: string;
  name?: string;
}

export interface WatermarkOptions {
  /** 水印文字（单行，空白会折叠）。 */
  text: string;
  /** 字号（pt）。 */
  fontSize: number;
  /** 0–1 透明度。 */
  opacity: number;
  /** 旋转角度（度，逆时针为正）。 */
  rotation: number;
}

/** 非 ASCII 水印的透明 PNG 渲染结果；width/height 为期望的 PDF 绘制尺寸（pt）。 */
export interface RenderedWatermark {
  bytes: Uint8Array;
  width: number;
  height: number;
}

export type WatermarkImageRenderer = (options: WatermarkOptions) => Promise<RenderedWatermark>;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function normalizeText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** 水印文字是否只包含 ASCII 可打印字符（可安全使用 pdf-lib 标准字体）。 */
export function isAsciiText(text: string): boolean {
  return /^[\x20-\x7E]+$/.test(text);
}

function isPng(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  );
}

function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

async function loadPdf(bytes: Uint8Array): Promise<PDFDocument> {
  if (bytes.length === 0) throw new Error('PDF 文件为空');
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false });
  } catch {
    throw new Error('无法读取 PDF（文件可能已损坏、被截断或已加密）');
  }
}

/** 读取 PDF 页数；损坏或加密文件会抛出可读错误。 */
export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  const document = await loadPdf(bytes);
  return document.getPageCount();
}

/** 按传入顺序合并多个 PDF。 */
export async function mergePdfBytes(documents: readonly Uint8Array[]): Promise<Uint8Array> {
  if (documents.length === 0) throw new Error('请至少添加一份 PDF');
  if (documents.length === 1) return new Uint8Array(documents[0]!);

  const merged = await PDFDocument.create();
  for (let index = 0; index < documents.length; index += 1) {
    const source = await loadPdf(documents[index]!);
    const copied = await merged.copyPages(source, source.getPageIndices());
    for (const page of copied) merged.addPage(page);
  }
  return merged.save();
}

/**
 * 按 1-based 页码数组提取页面；保留传入顺序（调用方通常先经 parsePageRanges 去重保序）。
 */
export async function extractPdfPages(
  bytes: Uint8Array,
  pages: readonly number[],
): Promise<Uint8Array> {
  if (pages.length === 0) throw new Error('请至少选择一页');
  const source = await loadPdf(bytes);
  const total = source.getPageCount();

  for (const page of pages) {
    if (!Number.isSafeInteger(page) || page < 1 || page > total) {
      throw new Error(`页码越界：${page}（文档共 ${total} 页）`);
    }
  }

  const output = await PDFDocument.create();
  const copied = await output.copyPages(
    source,
    pages.map((page) => page - 1),
  );
  for (const page of copied) output.addPage(page);
  return output.save();
}

/**
 * 将图片逐张生成 PDF：A4 模式等比居中适配（留 24pt 白边），原图模式按图片像素尺寸单页生成。
 * JPEG 直接 lossless 嵌入，PNG 保留 alpha / 无损。
 */
export async function createPdfFromImages(
  images: readonly PdfImageInput[],
  layout: ImageToPdfLayout = 'a4',
): Promise<Uint8Array> {
  if (images.length === 0) throw new Error('请至少添加一张 JPEG / PNG 图片');

  const document = await PDFDocument.create();

  for (const input of images) {
    const bytes = input.bytes;
    if (bytes.length === 0) throw new Error(`图片 ${input.name ?? ''} 为空`);

    let embedded;
    if (isJpeg(bytes)) {
      try {
        embedded = await document.embedJpg(bytes);
      } catch {
        throw new Error(`JPEG 解码失败：${input.name ?? '未命名图片'}`);
      }
    } else if (isPng(bytes)) {
      try {
        embedded = await document.embedPng(bytes);
      } catch {
        throw new Error(`PNG 解码失败：${input.name ?? '未命名图片'}`);
      }
    } else {
      throw new Error(`仅支持 JPEG / PNG 图片：${input.name ?? '未命名图片'}`);
    }

    const imageWidth = Math.max(1, embedded.width);
    const imageHeight = Math.max(1, embedded.height);

    if (layout === 'a4') {
      const page = document.addPage([A4_SIZE.width, A4_SIZE.height]);
      const maxWidth = A4_SIZE.width - A4_MARGIN * 2;
      const maxHeight = A4_SIZE.height - A4_MARGIN * 2;
      const scale = Math.min(maxWidth / imageWidth, maxHeight / imageHeight);
      const drawWidth = imageWidth * scale;
      const drawHeight = imageHeight * scale;
      page.drawImage(embedded, {
        x: (A4_SIZE.width - drawWidth) / 2,
        y: (A4_SIZE.height - drawHeight) / 2,
        width: drawWidth,
        height: drawHeight,
      });
    } else {
      const page = document.addPage([imageWidth, imageHeight]);
      page.drawImage(embedded, { x: 0, y: 0, width: imageWidth, height: imageHeight });
    }
  }

  return document.save();
}

function rotatedOrigin(
  centerX: number,
  centerY: number,
  width: number,
  height: number,
  rotation: number,
): { x: number; y: number } {
  const radians = (rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    x: centerX - (width / 2) * cos + (height / 2) * sin,
    y: centerY - (width / 2) * sin - (height / 2) * cos,
  };
}

/**
 * 给 PDF 的每一页叠加同一文字水印。
 *
 * - 纯 ASCII 使用 Helvetica 标准字体直接绘制；
 * - 含中文等非 ASCII 字符时必须提供透明 PNG 渲染器（离屏 Canvas），
 *   绝不会把非 WinAnsi 字符交给标准字体，从而规避 `WinAnsi cannot encode`；
 * - 所有页面共用同一个字体/图片资源，导出体积可控。
 */
export async function applyTextWatermark(
  bytes: Uint8Array,
  options: WatermarkOptions,
  renderPng?: WatermarkImageRenderer,
): Promise<Uint8Array> {
  const text = normalizeText(options.text);
  if (!text) throw new Error('请输入水印文字');

  const fontSize = clamp(Number(options.fontSize) || 36, 4, 240);
  const opacity = clamp(Number(options.opacity), 0, 1);
  const rotation = Number.isFinite(options.rotation) ? options.rotation : -30;
  const normalized: WatermarkOptions = { text, fontSize, opacity, rotation };

  const document = await loadPdf(bytes);
  const pages = document.getPages();
  if (pages.length === 0) throw new Error('PDF 没有任何页面');

  let font: PDFFont | null = null;
  let image: PDFImage | null = null;
  let imageSize: { width: number; height: number } | null = null;

  if (isAsciiText(text)) {
    font = await document.embedFont(StandardFonts.Helvetica);
  } else {
    if (!renderPng) {
      throw new Error('水印包含非 ASCII 字符，需要通过离屏 Canvas 渲染为透明 PNG 后嵌入');
    }
    const rendered = await renderPng(normalized);
    if (rendered.bytes.length === 0 || !(rendered.width > 0) || !(rendered.height > 0)) {
      throw new Error('文字水印 PNG 渲染结果无效');
    }
    image = await document.embedPng(rendered.bytes);
    imageSize = { width: rendered.width, height: rendered.height };
  }

  for (const page of pages) {
    const { width: pageWidth, height: pageHeight } = page.getSize();
    const centerX = pageWidth / 2;
    const centerY = pageHeight / 2;

    if (font) {
      let size = fontSize;
      const naturalWidth = font.widthOfTextAtSize(text, size);
      const maxWidth = pageWidth * 0.86;
      if (naturalWidth > maxWidth) {
        size = Math.max(4, (size * maxWidth) / naturalWidth);
      }
      const textWidth = font.widthOfTextAtSize(text, size);
      const textHeight = font.heightAtSize(size);
      const origin = rotatedOrigin(centerX, centerY, textWidth, textHeight, rotation);
      page.drawText(text, {
        x: origin.x,
        y: origin.y,
        size,
        font,
        // 中性灰：白底文档与深色扫描件上都可辨识（最终视觉强度由 opacity 控制）。
        color: rgb(0.5, 0.5, 0.5),
        opacity,
        rotate: degrees(rotation),
      });
      continue;
    }

    if (image && imageSize) {
      const maxWidth = pageWidth * 0.86;
      const maxHeight = pageHeight * 0.86;
      const fit = Math.min(1, maxWidth / imageSize.width, maxHeight / imageSize.height);
      const drawWidth = imageSize.width * fit;
      const drawHeight = imageSize.height * fit;
      const origin = rotatedOrigin(centerX, centerY, drawWidth, drawHeight, rotation);
      page.drawImage(image, {
        x: origin.x,
        y: origin.y,
        width: drawWidth,
        height: drawHeight,
        opacity,
        rotate: degrees(rotation),
      });
    }
  }

  return document.save();
}
