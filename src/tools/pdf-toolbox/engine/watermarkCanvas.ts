import { canvasToBlob } from '../../../shared/utils/image';
import type { RenderedWatermark, WatermarkOptions } from './pdf';

const FONT_STACK =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", "Noto Sans SC", sans-serif';
const RENDER_SCALE = 2;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * 用离屏 Canvas 把任意文字（中文、emoji、标点等）绘制为白色透明底 PNG。
 * pdf-lib 只需嵌入这张图片，从而完全绕开标准字体仅支持 WinAnsi 的限制。
 */
export async function renderWatermarkPng(options: WatermarkOptions): Promise<RenderedWatermark> {
  const text = options.text.replace(/\s+/g, ' ').trim();
  if (!text) throw new Error('请输入水印文字');
  if (typeof document === 'undefined') {
    throw new Error('当前环境不支持 Canvas，无法渲染非 ASCII 水印');
  }

  const fontSize = clamp(options.fontSize || 36, 4, 240);
  let scale = RENDER_SCALE;
  let fontPx = fontSize * scale;
  let fontSpec = `700 ${fontPx}px ${FONT_STACK}`;

  const measureCanvas = document.createElement('canvas');
  const measureContext = measureCanvas.getContext('2d');
  if (!measureContext) throw new Error('Canvas 不可用，无法渲染文字水印');
  measureContext.font = fontSpec;
  let metrics = measureContext.measureText(text);

  const horizontalPadding = Math.max(2, fontPx * 0.18);
  const verticalPadding = Math.max(2, fontPx * 0.14);
  let ascent = Math.max(metrics.actualBoundingBoxAscent || fontPx * 0.82, fontPx * 0.72);
  let descent = Math.max(metrics.actualBoundingBoxDescent || fontPx * 0.22, fontPx * 0.14);
  let width = Math.ceil(Math.max(metrics.width, fontPx * 0.5) + horizontalPadding * 2);
  let height = Math.ceil(ascent + descent + verticalPadding * 2);

  // 超长文字：整体缩小渲染倍率，但返回的 PDF 尺寸保持不变，绝不截断内容。
  const maxPixels = 4096;
  if (width > maxPixels || height > maxPixels) {
    const fit = Math.min(maxPixels / width, maxPixels / height, 1);
    scale *= fit;
    fontPx = fontSize * scale;
    fontSpec = `700 ${fontPx}px ${FONT_STACK}`;
    measureContext.font = fontSpec;
    metrics = measureContext.measureText(text);
    ascent = Math.max(metrics.actualBoundingBoxAscent || fontPx * 0.82, fontPx * 0.72);
    descent = Math.max(metrics.actualBoundingBoxDescent || fontPx * 0.22, fontPx * 0.14);
    width = Math.ceil(Math.max(metrics.width, fontPx * 0.5) + horizontalPadding * 2);
    height = Math.ceil(ascent + descent + verticalPadding * 2);
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 不可用，无法渲染文字水印');

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.font = fontSpec;
  // 与 ASCII 文字水印保持同一中性灰，白底与深色文档上都可辨识。
  context.fillStyle = '#808080';
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.fillText(text, horizontalPadding, verticalPadding + ascent);

  const blob = await canvasToBlob(canvas, 'image/png');
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    // 返回 1x 的物理尺寸，绘制时与字号保持可靠的视觉比例。
    width: canvas.width / scale,
    height: canvas.height / scale,
  };
}
