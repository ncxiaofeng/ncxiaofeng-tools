import type { FrameLayout, LoadedLogo, TemplateDrawOptions } from './types';

/** 模板绘制器集合：所有前景原图均严格 1:1 drawImage，零重采样、零裁切。 */

type DrawSource = CanvasImageSource;
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export const SANS = 'ui-sans-serif, system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

function trackedText(
  ctx: Ctx,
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

interface TextSegment {
  text: string;
  font: string;
  color: string;
}

function segmentsWidth(ctx: Ctx, segments: readonly TextSegment[]): number {
  const previous = ctx.font;
  let width = 0;
  for (const segment of segments) {
    ctx.font = segment.font;
    width += ctx.measureText(segment.text).width;
  }
  ctx.font = previous;
  return width;
}

function drawSegmentsCentered(ctx: Ctx, segments: readonly TextSegment[], x: number, y: number): void {
  const total = segmentsWidth(ctx, segments);
  let cursor = x - total / 2;
  const previousAlign = ctx.textAlign;
  ctx.textAlign = 'left';
  for (const segment of segments) {
    if (!segment.text) continue;
    ctx.font = segment.font;
    ctx.fillStyle = segment.color;
    ctx.fillText(segment.text, cursor, y);
    cursor += ctx.measureText(segment.text).width;
  }
  ctx.textAlign = previousAlign;
}

/** 按最大宽度收敛字号，杜绝长厂商名 / 机型与主按钮撞车。 */
function fitFont(
  ctx: Ctx,
  text: string,
  maxWidth: number,
  size: number,
  weight: number,
  family: string,
  minSize = 9,
): number {
  let current = size;
  ctx.font = `${weight} ${current}px ${family}`;
  while (current > minSize && ctx.measureText(text).width > maxWidth) {
    current -= 1;
    ctx.font = `${weight} ${current}px ${family}`;
  }
  return current;
}

/** 现代无衬线体启用等宽数字，令相机参数在左右双行中对齐更稳定。 */
function enableTabularNums(ctx: Ctx): void {
  const target = ctx as Ctx & { fontVariantNumeric?: string };
  if ('fontVariantNumeric' in target) target.fontVariantNumeric = 'tabular-nums';
}

/** 以指定字重 / 字号测量无衬线文本宽度（不依赖等宽字体）。 */
function measureSans(ctx: Ctx, text: string, weight: number, size: number): number {
  ctx.font = `${weight} ${size}px ${SANS}`;
  enableTabularNums(ctx);
  return ctx.measureText(text).width;
}

/** 与 drawLogoBox 保持一致的真实宽高比宽度计算。 */
function logoDrawWidth(logo: LoadedLogo | null, maxHeight: number, maxWidth: number): number {
  if (!logo || !logo.aspectRatio) return 0;
  const height = Math.max(1, Math.min(maxHeight, maxWidth / logo.aspectRatio));
  return Math.min(maxWidth, height * logo.aspectRatio);
}

function roundRectPath(ctx: Ctx, x: number, y: number, width: number, height: number, radius: number): void {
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

function drawOriginal(ctx: Ctx, source: DrawSource, layout: FrameLayout): void {
  ctx.drawImage(source, layout.imageX, layout.imageY, layout.origW, layout.origH);
}

/**
 * 按解码后的真实宽高比绘制官方 SVG：高度受限于条高，宽度受限于预留区域，
 * 绝不变形、绝不与文字重叠。返回实际占用宽度（无 Logo 时为 0）。
 */
function drawLogoBox(
  ctx: Ctx,
  options: TemplateDrawOptions,
  x: number,
  centerY: number,
  maxHeight: number,
  maxWidth: number,
): number {
  const logo: LoadedLogo | null = options.logo ?? null;
  if (!options.showLogo || !logo || !logo.aspectRatio) return 0;
  let height = Math.max(1, Math.min(maxHeight, maxWidth / logo.aspectRatio));
  let width = height * logo.aspectRatio;
  if (width > maxWidth) {
    width = maxWidth;
    height = width / logo.aspectRatio;
  }
  ctx.drawImage(logo.source, x, centerY - height / 2, width, height);
  return width;
}

/**
 * 专业底栏（暗黑 / 纯白 / 经典白共用）：
 * 左下双行 + 右侧官方标 | 竖线 | 左对齐双行参数（全无衬线，黄金三段式）。
 */
function proBar(
  ctx: Ctx,
  source: DrawSource,
  layout: FrameLayout,
  options: TemplateDrawOptions,
  dark: boolean,
  classic = false,
): void {
  const primary = dark ? '#ffffff' : '#14161a';
  const secondary = dark ? 'rgba(255,255,255,0.78)' : '#5b616e';
  const dateColor = dark ? 'rgba(255,255,255,0.75)' : '#6b7280';
  const divider = dark ? 'rgba(255,255,255,0.55)' : '#d93829';

  ctx.fillStyle = dark ? '#000000' : '#ffffff';
  ctx.fillRect(0, 0, layout.outW, layout.outH);
  drawOriginal(ctx, source, layout);

  const barTop = layout.imageY + layout.imageH;
  const barH = layout.padBottom;
  const inset = Math.max(10, Math.round(layout.shortEdge * 0.028));
  const gap = Math.max(6, Math.round(layout.shortEdge * 0.016));
  const mainY = barTop + barH * 0.37;
  const subY = barTop + barH * 0.67;

  if (classic) {
    ctx.strokeStyle = 'rgba(17,19,24,0.14)';
    ctx.lineWidth = Math.max(1, layout.shortEdge * 0.0015);
    ctx.beginPath();
    ctx.moveTo(inset, barTop + barH * 0.16);
    ctx.lineTo(layout.outW - inset, barTop + barH * 0.16);
    ctx.stroke();
  }

  const mainText = options.fields.modelLine;
  const subText = options.fields.lensLine || options.fields.rawMake || options.fields.brand;
  const params = options.fields.paramsLine.replace(/\s+/g, ' ');
  const date = options.fields.dateLine;

  // 先测量右主行与右副行最大宽度，确定右侧文字块左边缘。
  const rightBlockW = Math.max(
    measureSans(ctx, params, 500, layout.paramFontSize),
    measureSans(ctx, date, 400, layout.dateFontSize),
  );
  const rightTextX = layout.outW - inset - rightBlockW;
  const dividerX = rightTextX - gap;

  const logoMaxH = Math.round(barH * 0.54);
  const logoMaxW = Math.round(layout.shortEdge * 0.16);
  const hasLogo = options.showLogo && Boolean(options.logo);
  const logoW = hasLogo ? logoDrawWidth(options.logo ?? null, logoMaxH, logoMaxW) : 0;
  const logoX = dividerX - gap - logoW;
  const leftMaxW = Math.max(24, (hasLogo ? logoX : dividerX) - gap - inset);

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  enableTabularNums(ctx);
  fitFont(ctx, mainText, leftMaxW, layout.titleFontSize, 500, SANS);
  ctx.fillStyle = primary;
  ctx.fillText(mainText, inset, mainY);
  fitFont(ctx, subText, leftMaxW, layout.subFontSize, 400, SANS);
  ctx.fillStyle = secondary;
  ctx.fillText(subText, inset, subY);

  // 右侧两行统一左对齐，从 rightTextX 起笔，与竖线左侧留白恒定、两行左边缘齐平。
  ctx.textAlign = 'left';
  ctx.font = `500 ${layout.paramFontSize}px ${SANS}`;
  ctx.fillStyle = primary;
  ctx.fillText(params, rightTextX, mainY);
  ctx.font = `400 ${layout.dateFontSize}px ${SANS}`;
  ctx.fillStyle = dateColor;
  ctx.fillText(date, rightTextX, subY);

  ctx.strokeStyle = divider;
  ctx.lineWidth = Math.max(1.5, layout.shortEdge * 0.0018);
  ctx.beginPath();
  ctx.moveTo(dividerX, barTop + barH * 0.22);
  ctx.lineTo(dividerX, barTop + barH * 0.78);
  ctx.stroke();

  if (hasLogo) {
    drawLogoBox(ctx, options, logoX, barTop + barH * 0.52, logoMaxH, logoMaxW);
  }
  ctx.textAlign = 'left';
}

function darkGallery(
  ctx: Ctx,
  source: DrawSource,
  layout: FrameLayout,
  options: TemplateDrawOptions,
): void {
  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, layout.outW, layout.outH);
  drawOriginal(ctx, source, layout);

  const centerX = layout.outW / 2;
  const imageBottom = layout.imageY + layout.imageH;
  const firstY = imageBottom + layout.padBottom * 0.36;
  const secondY = imageBottom + layout.padBottom * 0.68;
  const inset = Math.max(10, Math.round(layout.shortEdge * 0.04));

  const brand = options.fields.brand || '';
  const model = options.fields.modelLine;
  const modelShort = brand && model.toUpperCase().startsWith(brand.toUpperCase())
    ? model.slice(brand.length).trim()
    : model;

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  enableTabularNums(ctx);
  const segments: TextSegment[] = [];
  if (brand) {
    segments.push({ text: brand, font: `700 ${layout.titleFontSize}px ${SANS}`, color: '#ffffff' });
  }
  if (modelShort) {
    segments.push({
      text: `${brand ? ' ' : ''}${modelShort}`,
      font: `400 ${layout.titleFontSize}px ${SANS}`,
      color: '#ffffff',
    });
  }
  if (brand && modelShort) {
    segments.push({
      text: '  |  ',
      font: `400 ${layout.titleFontSize}px ${SANS}`,
      color: 'rgba(255,255,255,0.55)',
    });
    segments.push({
      text: brand,
      font: `400 ${layout.titleFontSize}px ${SANS}`,
      color: 'rgba(255,255,255,0.9)',
    });
  }
  if (segments.length === 0) {
    segments.push({ text: model, font: `600 ${layout.titleFontSize}px ${SANS}`, color: '#ffffff' });
  }
  drawSegmentsCentered(ctx, segments, centerX, firstY);

  const params = options.fields.paramsLine.replace(/\s+/g, '   ');
  const paramSize = fitFont(ctx, params, Math.max(24, layout.outW - inset * 2), layout.metaFontSize, 400, SANS);
  ctx.font = `400 ${paramSize}px ${SANS}`;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.textAlign = 'center';
  ctx.fillText(params, centerX, secondY);
  ctx.textAlign = 'left';
}

/** 经典纯白相框：与专业底栏共用无衬线左对齐三段式，额外保留顶部细分隔线。 */
function classicWhite(
  ctx: Ctx,
  source: DrawSource,
  layout: FrameLayout,
  options: TemplateDrawOptions,
): void {
  proBar(ctx, source, layout, options, false, true);
}

function leicaBar(
  ctx: Ctx,
  source: DrawSource,
  layout: FrameLayout,
  options: TemplateDrawOptions,
): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, layout.outW, layout.outH);
  drawOriginal(ctx, source, layout);

  const barTop = layout.imageY + layout.imageH;
  const inset = Math.max(8, Math.round(layout.padBottom * 0.35));
  ctx.fillStyle = '#111318';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `700 ${layout.titleFontSize}px ${SANS}`;
  ctx.fillText(options.fields.modelLine, inset, barTop + layout.padBottom * 0.4);
  ctx.font = `${layout.metaFontSize}px ${SANS}`;
  ctx.fillStyle = '#5b616e';
  ctx.fillText(options.fields.lensLine || options.fields.rawMake, inset, barTop + layout.padBottom * 0.75);

  const redWidth = Math.max(12, Math.round(layout.shortEdge * 0.026));
  ctx.fillStyle = '#d93829';
  ctx.fillRect(
    layout.outW - inset - redWidth,
    barTop + layout.padBottom * 0.32,
    redWidth,
    Math.max(2, Math.round(layout.shortEdge * 0.004)),
  );
  ctx.textAlign = 'right';
  ctx.fillStyle = '#111318';
  ctx.font = `600 ${layout.metaFontSize}px ${MONO}`;
  ctx.fillText(options.fields.paramsLine, layout.outW - inset, barTop + layout.padBottom * 0.58);
  ctx.fillStyle = '#5b616e';
  ctx.fillText(options.fields.dateLine, layout.outW - inset, barTop + layout.padBottom * 0.84);
  drawLogoBox(
    ctx,
    options,
    layout.outW - inset - Math.round(layout.shortEdge * 0.14),
    barTop + layout.padBottom * 0.86,
    Math.max(10, Math.round(layout.shortEdge * 0.016)),
    Math.round(layout.shortEdge * 0.14),
  );
  ctx.textAlign = 'left';
}

function glassFloat(
  ctx: Ctx,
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
  ctx.font = `${layout.metaFontSize}px ${MONO}`;
  trackedText(ctx, options.fields.paramsLine, layout.outW / 2, pillY + pillHeight / 2, layout.metaFontSize * 0.18);
}

function polaroidFilm(
  ctx: Ctx,
  source: DrawSource,
  layout: FrameLayout,
  options: TemplateDrawOptions,
): void {
  ctx.fillStyle = '#f4f0e6';
  ctx.fillRect(0, 0, layout.outW, layout.outH);
  drawOriginal(ctx, source, layout);

  const inset = Math.max(10, Math.round(layout.padLeft * 0.8));
  const base = layout.imageY + layout.imageH;
  ctx.fillStyle = '#332e28';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.font = `italic ${layout.titleFontSize}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(options.fields.signature || options.fields.modelLine, inset, base + layout.padBottom * 0.42);
  ctx.font = `${layout.metaFontSize}px ${MONO}`;
  ctx.fillStyle = '#6b6358';
  ctx.fillText(options.fields.paramsLine, inset, base + layout.padBottom * 0.74);

  ctx.textAlign = 'right';
  ctx.font = `italic ${layout.metaFontSize}px Georgia, 'Times New Roman', serif`;
  ctx.fillText(options.fields.location, layout.outW - inset, base + layout.padBottom * 0.42);
  ctx.font = `${layout.metaFontSize}px ${MONO}`;
  ctx.fillText(options.fields.dateLine, layout.outW - inset, base + layout.padBottom * 0.74);
  ctx.textAlign = 'left';
}

export const TEMPLATE_DRAWERS = {
  'pro-bar-dark': (ctx: Ctx, source: DrawSource, layout: FrameLayout, options: TemplateDrawOptions) =>
    proBar(ctx, source, layout, options, true),
  'pro-bar-light': (ctx: Ctx, source: DrawSource, layout: FrameLayout, options: TemplateDrawOptions) =>
    proBar(ctx, source, layout, options, false),
  'dark-gallery': darkGallery,
  'classic-white': classicWhite,
  'leica-bar': leicaBar,
  'glass-float': glassFloat,
  'polaroid-film': polaroidFilm,
} as const;

export function drawFrame(
  ctx: Ctx,
  source: DrawSource,
  layout: FrameLayout,
  options: TemplateDrawOptions,
): void {
  TEMPLATE_DRAWERS[layout.template](ctx, source, layout, options);
}
