import type { FrameLayout, TemplateDrawOptions } from './types';

/** 模板绘制器集合：所有前景原图均严格 1:1 drawImage，零重采样、零裁切。 */

type DrawSource = CanvasImageSource;

function trackedText(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
  align: 'left' | 'center' | 'right' = 'center',
): void {
  if (!text) return;
  const chars = Array.from(text);
  const widths = chars.map((char) => ctx.measureText(char).width);
  const total = widths.reduce((sum, width) => sum + width, 0) + spacing * (chars.length - 1);
  let cursor = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const previousAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  chars.forEach((char, index) => {
    ctx.fillText(char, cursor, y);
    cursor += widths[index]! + spacing;
  });
  ctx.textAlign = previousAlign;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawOriginal(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  source: DrawSource,
  layout: FrameLayout,
): void {
  ctx.drawImage(source, layout.imageX, layout.imageY, layout.origW, layout.origH);
}

function drawLogo(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  options: TemplateDrawOptions,
  x: number,
  y: number,
  width: number,
  height: number,
): void {
  if (!options.showLogo || !options.logo) return;
  ctx.drawImage(options.logo, x, y, width, height);
}

function darkGallery(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  source: DrawSource,
  layout: FrameLayout,
  options: TemplateDrawOptions,
): void {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, layout.outW, layout.outH);
  drawOriginal(ctx, source, layout);

  const centerX = layout.outW / 2;
  const firstY = layout.imageY + layout.imageH + layout.padBottom * 0.46;
  const secondY = layout.imageY + layout.imageH + layout.padBottom * 0.78;
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${layout.titleFontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  trackedText(ctx, options.fields.modelLine, centerX, firstY, layout.titleFontSize * 0.16);
  ctx.globalAlpha = 0.72;
  ctx.font = `${layout.metaFontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  trackedText(ctx, options.fields.paramsLine, centerX, secondY, layout.metaFontSize * 0.22);
  ctx.globalAlpha = 1;
}

function classicWhite(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  source: DrawSource,
  layout: FrameLayout,
  options: TemplateDrawOptions,
): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, layout.outW, layout.outH);
  drawOriginal(ctx, source, layout);

  const barTop = layout.imageY + layout.imageH;
  const barHeight = layout.padBottom;
  const inset = Math.round(layout.padLeft * 0.55);
  const lineY = barTop + Math.round(barHeight * 0.18);
  ctx.strokeStyle = 'rgba(17,19,24,0.14)';
  ctx.lineWidth = Math.max(1, Math.round(layout.shortEdge * 0.0015));
  ctx.beginPath();
  ctx.moveTo(inset, lineY);
  ctx.lineTo(layout.outW - inset, lineY);
  ctx.stroke();

  ctx.fillStyle = '#111318';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `600 ${layout.titleFontSize}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillText(options.fields.modelLine, inset, barTop + barHeight * 0.52);
  ctx.font = `${layout.metaFontSize}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillStyle = '#5b616e';
  ctx.fillText(options.fields.lensLine, inset, barTop + barHeight * 0.78);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#111318';
  ctx.font = `${layout.metaFontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  ctx.fillText(options.fields.paramsLine, layout.outW - inset, barTop + barHeight * 0.52);
  ctx.fillStyle = '#5b616e';
  ctx.fillText(options.fields.dateLine, layout.outW - inset, barTop + barHeight * 0.78);
  drawLogo(
    ctx,
    options,
    layout.outW - inset - Math.round(layout.shortEdge * 0.12),
    barTop + barHeight * 0.72,
    Math.round(layout.shortEdge * 0.09),
    Math.round(layout.shortEdge * 0.018),
  );
  ctx.textAlign = 'left';
}

function leicaBar(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  source: DrawSource,
  layout: FrameLayout,
  options: TemplateDrawOptions,
): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, layout.outW, layout.outH);
  drawOriginal(ctx, source, layout);

  const barTop = layout.imageY + layout.imageH;
  const inset = Math.round(layout.padBottom * 0.35);
  ctx.fillStyle = '#111318';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `700 ${layout.titleFontSize}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillText(options.fields.modelLine, inset, barTop + layout.padBottom * 0.4);
  ctx.font = `${layout.metaFontSize}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillStyle = '#5b616e';
  ctx.fillText(options.fields.lensLine, inset, barTop + layout.padBottom * 0.75);

  const redWidth = Math.max(12, Math.round(layout.shortEdge * 0.026));
  ctx.fillStyle = '#d93829';
  ctx.fillRect(layout.outW - inset - redWidth, barTop + layout.padBottom * 0.32, redWidth, Math.max(2, Math.round(layout.shortEdge * 0.004)));
  ctx.textAlign = 'right';
  ctx.fillStyle = '#111318';
  ctx.font = `600 ${layout.metaFontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  ctx.fillText(options.fields.paramsLine, layout.outW - inset, barTop + layout.padBottom * 0.58);
  ctx.fillStyle = '#5b616e';
  ctx.font = `${layout.metaFontSize}px ui-sans-serif, system-ui, sans-serif`;
  ctx.fillText(options.fields.dateLine, layout.outW - inset, barTop + layout.padBottom * 0.84);
  drawLogo(
    ctx,
    options,
    layout.outW - inset - Math.round(layout.shortEdge * 0.12),
    barTop + layout.padBottom * 0.78,
    Math.round(layout.shortEdge * 0.09),
    Math.round(layout.shortEdge * 0.016),
  );
  ctx.textAlign = 'left';
}

function glassFloat(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  source: DrawSource,
  layout: FrameLayout,
  options: TemplateDrawOptions,
): void {
  ctx.fillStyle = '#0b0d11';
  ctx.fillRect(0, 0, layout.outW, layout.outH);

  // 仅底层背景做模糊放大压暗；前景原图仍然 1:1 绘制。
  const blurScale = Math.max(layout.outW / layout.origW, layout.outH / layout.origH) * 1.08;
  const bgW = layout.origW * blurScale;
  const bgH = layout.origH * blurScale;
  const blurable = ctx as CanvasRenderingContext2D;
  blurable.filter = `blur(${Math.max(4, Math.round(layout.shortEdge * 0.035))}px) brightness(0.48)`;
  ctx.drawImage(source, (layout.outW - bgW) / 2, (layout.outH - bgH) / 2, bgW, bgH);
  blurable.filter = 'none';

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = Math.max(8, Math.round(layout.shortEdge * 0.04));
  ctx.shadowOffsetY = Math.max(3, Math.round(layout.shortEdge * 0.012));
  ctx.fillStyle = '#000000';
  roundRectPath(ctx, layout.imageX, layout.imageY, layout.imageW, layout.imageH, layout.cornerRadius);
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, layout.imageX, layout.imageY, layout.imageW, layout.imageH, layout.cornerRadius);
  ctx.clip();
  drawOriginal(ctx, source, layout);
  ctx.restore();

  const pillHeight = Math.max(30, Math.round(layout.padBottom * 0.62));
  const pillWidth = Math.min(layout.outW - layout.padLeft * 2, Math.max(220, layout.origW * 0.72));
  const pillX = (layout.outW - pillWidth) / 2;
  const pillY = layout.imageY + layout.imageH + (layout.padBottom - pillHeight) / 2;
  ctx.fillStyle = 'rgba(11,13,17,0.72)';
  roundRectPath(ctx, pillX, pillY, pillWidth, pillHeight, pillHeight / 2);
  ctx.fill();
  ctx.fillStyle = '#f3f4f6';
  ctx.textBaseline = 'middle';
  ctx.font = `${layout.metaFontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  trackedText(ctx, options.fields.paramsLine, layout.outW / 2, pillY + pillHeight / 2, layout.metaFontSize * 0.18);
}

function polaroidFilm(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  source: DrawSource,
  layout: FrameLayout,
  options: TemplateDrawOptions,
): void {
  ctx.fillStyle = '#f4f0e6';
  ctx.fillRect(0, 0, layout.outW, layout.outH);
  drawOriginal(ctx, source, layout);

  const inset = Math.round(layout.padLeft * 0.8);
  const base = layout.imageY + layout.imageH;
  ctx.fillStyle = '#332e28';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `italic ${layout.titleFontSize}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(options.fields.signature || options.fields.modelLine, inset, base + layout.padBottom * 0.42);
  ctx.font = `${layout.metaFontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  ctx.fillStyle = '#6b6358';
  ctx.fillText(options.fields.paramsLine, inset, base + layout.padBottom * 0.74);

  ctx.textAlign = 'right';
  ctx.font = `italic ${layout.metaFontSize}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(options.fields.location, layout.outW - inset, base + layout.padBottom * 0.42);
  ctx.font = `${layout.metaFontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
  ctx.fillText(options.fields.dateLine, layout.outW - inset, base + layout.padBottom * 0.74);
  ctx.textAlign = 'left';
}

export const TEMPLATE_DRAWERS = {
  'dark-gallery': darkGallery,
  'classic-white': classicWhite,
  'leica-bar': leicaBar,
  'glass-float': glassFloat,
  'polaroid-film': polaroidFilm,
} as const;

export function drawFrame(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  source: DrawSource,
  layout: FrameLayout,
  options: TemplateDrawOptions,
): void {
  TEMPLATE_DRAWERS[layout.template](ctx, source, layout, options);
}
