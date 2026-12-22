/** 临时挪车立牌：配置收敛、三套风格、布局计算与高分辨率 Canvas 渲染。 */

export type ParkingCardStyleId = 'dark-luxury' | 'swiss-white' | 'warm-yellow';

export interface ParkingConfig {
  phone: string;
  plate: string;
  slogan: string;
  style: ParkingCardStyleId;
}

export interface ParkingStyle {
  id: ParkingCardStyleId;
  name: string;
  description: string;
  background: string;
  foreground: string;
  muted: string;
  accent: string;
  titleColor: string;
  fontFamily: string;
  titleFamily: string;
  titleWeight: number;
  align: 'center' | 'left';
  pattern: 'frames' | 'grid' | 'hazard';
  kicker: string;
  title: string;
  subtitle: string;
  phoneLabel: string;
  plateLabel: string;
  footer: string;
}

export const PARKING_CARD_WIDTH = 1440;
export const PARKING_CARD_HEIGHT = 1920;
export const PARKING_CARD_STORAGE_KEY = 'fengtools:parking-card';

export const PARKING_STYLES: readonly ParkingStyle[] = [
  {
    id: 'dark-luxury',
    name: '暗黑轻奢',
    description: '深炭底 + 香槟金细框，衬线标题与高对比大号电话',
    background: '#0E0F12',
    foreground: '#F4EFE4',
    muted: '#9A9282',
    accent: '#C8A96B',
    titleColor: '#C8A96B',
    fontFamily: '"Noto Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif',
    titleFamily: '"Noto Serif SC", "Songti SC", "STSong", "SimSun", serif',
    titleWeight: 700,
    align: 'center',
    pattern: 'frames',
    kicker: 'PRIVATE PARKING · 临时停车',
    title: '临时停车',
    subtitle: '请多包涵 · 我马上来挪车',
    phoneLabel: '请致电车主',
    plateLabel: '车牌号码',
    footer: '文明停车 · 方便你我',
  },
  {
    id: 'swiss-white',
    name: '瑞士极简白',
    description: '纸面白底 + 瑞士红点缀，左对齐编辑排版与大号黑体',
    background: '#F7F6F2',
    foreground: '#111318',
    muted: '#6F6A60',
    accent: '#D93829',
    titleColor: '#111318',
    fontFamily: '"Inter", "Helvetica Neue", "Noto Sans SC", "Microsoft YaHei", sans-serif',
    titleFamily: '"Inter", "Helvetica Neue", "Noto Sans SC", "Microsoft YaHei", sans-serif',
    titleWeight: 800,
    align: 'left',
    pattern: 'grid',
    kicker: 'TEMPORARY PARKING · 临时停车',
    title: '临时停车',
    subtitle: '请电话联系，我会尽快挪车',
    phoneLabel: 'CALL / 联系电话',
    plateLabel: 'LICENSE PLATE / 车牌',
    footer: 'FENGTOOLS · 本地生成 · 零上传',
  },
  {
    id: 'warm-yellow',
    name: '温馨警示黄',
    description: '警示黄底 + 黑黄斜纹边带，亲和醒目的温馨提示',
    background: '#FFCF33',
    foreground: '#1C1A14',
    muted: '#5A4D20',
    accent: '#1C1A14',
    titleColor: '#1C1A14',
    fontFamily: '"Noto Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif',
    titleFamily: '"Noto Sans SC", "Microsoft YaHei", "PingFang SC", sans-serif',
    titleWeight: 900,
    align: 'center',
    pattern: 'hazard',
    kicker: '临时停车 · 请多关照',
    title: '临时停车',
    subtitle: '给您添麻烦了，马上就来挪车',
    phoneLabel: '请拨打电话',
    plateLabel: '车牌号',
    footer: '文明停车 · 从你我做起',
  },
] as const;

export const PARKING_STYLE_MAP: Readonly<Record<ParkingCardStyleId, ParkingStyle>> =
  Object.fromEntries(PARKING_STYLES.map((style) => [style.id, style])) as Record<
    ParkingCardStyleId,
    ParkingStyle
  >;

export const DEFAULT_PARKING_CONFIG: ParkingConfig = {
  phone: '138 0000 0000',
  plate: '京A·12345',
  slogan: '临时停车，请多多包涵；如需挪车，请电话联系，我马上赶到。谢谢！',
  style: 'dark-luxury',
};

export function sanitizeParkingConfig(raw: unknown): ParkingConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_PARKING_CONFIG };
  const source = raw as Record<string, unknown>;
  const style = PARKING_STYLES.some((item) => item.id === source.style)
    ? (source.style as ParkingCardStyleId)
    : DEFAULT_PARKING_CONFIG.style;
  const phone = typeof source.phone === 'string' ? source.phone.trim().slice(0, 30) : DEFAULT_PARKING_CONFIG.phone;
  const plate = typeof source.plate === 'string' ? source.plate.trim().slice(0, 16) : DEFAULT_PARKING_CONFIG.plate;
  const slogan =
    typeof source.slogan === 'string' && source.slogan.trim()
      ? source.slogan.trim().slice(0, 80)
      : DEFAULT_PARKING_CONFIG.slogan;
  return { phone, plate, slogan, style };
}

/** 中国大陆 11 位手机号格式化（3-4-4），其它号码（座机、短号等）保持原样。 */
export function formatPhoneForCard(phone: string): string {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('1')) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 13 && digits.startsWith('861')) {
    return `+86 ${digits.slice(2, 5)} ${digits.slice(5, 9)} ${digits.slice(9)}`;
  }
  return trimmed;
}

export interface ParkingCardLayout {
  width: number;
  height: number;
  scale: number;
  align: 'center' | 'left';
  paddingX: number;
  kickerY: number;
  titleY: number;
  subtitleY: number;
  phoneLabelY: number;
  phoneY: number;
  dividerY: number;
  plateLabelY: number;
  pillY: number;
  pillHeight: number;
  sloganStartY: number;
  sloganLineHeight: number;
  footerY: number;
  kickerFont: number;
  titleFont: number;
  subtitleFont: number;
  phoneLabelFont: number;
  phoneFont: number;
  plateFont: number;
  plateLabelFont: number;
  sloganFont: number;
  footerFont: number;
}

/** 以 1440×1920 为基准等比缩放；纯函数，可脱离 Canvas 单测。 */
export function computeParkingCardLayout(
  width: number,
  height: number,
  styleId: ParkingCardStyleId,
): ParkingCardLayout {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : PARKING_CARD_WIDTH;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : PARKING_CARD_HEIGHT;
  const style = PARKING_STYLE_MAP[styleId] ?? PARKING_STYLE_MAP['dark-luxury'];
  const scale = Math.min(safeWidth / PARKING_CARD_WIDTH, safeHeight / PARKING_CARD_HEIGHT);
  return {
    width: safeWidth,
    height: safeHeight,
    scale,
    align: style.align,
    paddingX: 120 * scale,
    kickerY: 240 * scale,
    titleY: 450 * scale,
    subtitleY: 570 * scale,
    phoneLabelY: 760 * scale,
    phoneY: 950 * scale,
    dividerY: 1035 * scale,
    plateLabelY: 1150 * scale,
    pillY: 1195 * scale,
    pillHeight: 210 * scale,
    sloganStartY: 1570 * scale,
    sloganLineHeight: 88 * scale,
    footerY: 1810 * scale,
    kickerFont: 30 * scale,
    titleFont: 118 * scale,
    subtitleFont: 40 * scale,
    phoneLabelFont: 34 * scale,
    phoneFont: 136 * scale,
    plateFont: 92 * scale,
    plateLabelFont: 32 * scale,
    sloganFont: 56 * scale,
    footerFont: 26 * scale,
  };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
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

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  baseSize: number,
  weight: number,
  family: string,
): number {
  let size = Math.max(12, baseSize);
  for (let guard = 0; guard < 80; guard += 1) {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth || size <= 18) break;
    size -= 2;
  }
  return size;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = '';
    for (const char of paragraph) {
      const candidate = line + char;
      if (line && ctx.measureText(candidate).width > maxWidth) {
        lines.push(line.trimEnd());
        line = char.trimStart();
      } else {
        line = candidate;
      }
    }
    if (line || paragraph === '') lines.push(line.trimEnd());
  }
  if (lines.length <= maxLines) return lines;
  const clipped = lines.slice(0, maxLines);
  clipped[maxLines - 1] = `${clipped[maxLines - 1]!.replace(/[，,。.]?$/, '')}…`;
  return clipped;
}

function drawFrames(
  ctx: CanvasRenderingContext2D,
  style: ParkingStyle,
  layout: ParkingCardLayout,
): void {
  const { width, height, scale } = layout;
  const glow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.36,
    width * 0.02,
    width * 0.5,
    height * 0.36,
    width * 0.92,
  );
  glow.addColorStop(0, 'rgba(200, 169, 107, 0.15)');
  glow.addColorStop(0.55, 'rgba(200, 169, 107, 0.05)');
  glow.addColorStop(1, 'rgba(200, 169, 107, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.strokeStyle = style.accent;
  ctx.lineWidth = Math.max(1, 2 * scale);
  ctx.globalAlpha = 0.6;
  const outer = 54 * scale;
  ctx.strokeRect(outer, outer, width - outer * 2, height - outer * 2);
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = Math.max(1, 1 * scale);
  const inner = 74 * scale;
  ctx.strokeRect(inner, inner, width - inner * 2, height - inner * 2);
  ctx.restore();

  // 四角极简取景框
  ctx.save();
  ctx.strokeStyle = style.accent;
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = Math.max(2, 3 * scale);
  const arm = 70 * scale;
  const corner = 92 * scale;
  const corners: Array<[number, number, number, number]> = [
    [corner, corner, 1, 1],
    [width - corner, corner, -1, 1],
    [corner, height - corner, 1, -1],
    [width - corner, height - corner, -1, -1],
  ];
  for (const [x, y, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x, y + arm * dy);
    ctx.lineTo(x, y);
    ctx.lineTo(x + arm * dx, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGrid(
  ctx: CanvasRenderingContext2D,
  style: ParkingStyle,
  layout: ParkingCardLayout,
): void {
  const { width, height, scale, paddingX } = layout;
  ctx.save();
  ctx.strokeStyle = style.foreground;
  ctx.globalAlpha = 0.055;
  ctx.lineWidth = Math.max(1, 1 * scale);
  for (let x = paddingX; x <= width - paddingX; x += 120 * scale) {
    ctx.beginPath();
    ctx.moveTo(x, 150 * scale);
    ctx.lineTo(x, height - 150 * scale);
    ctx.stroke();
  }
  for (let y = 150 * scale; y <= height - 150 * scale; y += 120 * scale) {
    ctx.beginPath();
    ctx.moveTo(paddingX, y);
    ctx.lineTo(width - paddingX, y);
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.fillStyle = style.accent;
  ctx.fillRect(paddingX, 140 * scale, 96 * scale, 14 * scale);
  ctx.globalAlpha = 0.85;
  ctx.fillRect(paddingX, height - 150 * scale, width - paddingX * 2, 2 * scale);
  ctx.restore();
}

function drawHazard(
  ctx: CanvasRenderingContext2D,
  style: ParkingStyle,
  layout: ParkingCardLayout,
): void {
  const { width, height, scale } = layout;
  const band = 74 * scale;
  ctx.save();
  ctx.fillStyle = style.foreground;
  for (const top of [0, height - band]) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, top, width, band);
    ctx.clip();
    const step = 190 * scale;
    const stripe = 86 * scale;
    for (let x = -band * 2; x < width + band * 2; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, top);
      ctx.lineTo(x + stripe, top);
      ctx.lineTo(x + stripe - band, top + band);
      ctx.lineTo(x - band, top + band);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawCenteredOrLeft(
  ctx: CanvasRenderingContext2D,
  text: string,
  layout: ParkingCardLayout,
  y: number,
): void {
  ctx.textAlign = layout.align === 'left' ? 'left' : 'center';
  ctx.fillText(text, layout.align === 'left' ? layout.paddingX : layout.width / 2, y);
}

/** 在已有 2D 上下文上绘制完整立牌（背景、装饰与全部文案）。 */
export function drawParkingCard(
  ctx: CanvasRenderingContext2D,
  config: ParkingConfig,
  width = PARKING_CARD_WIDTH,
  height = PARKING_CARD_HEIGHT,
): void {
  const style = PARKING_STYLE_MAP[config.style] ?? PARKING_STYLE_MAP['dark-luxury'];
  const layout = computeParkingCardLayout(width, height, style.id);
  const { scale, paddingX } = layout;
  const x = layout.align === 'left' ? paddingX : layout.width / 2;
  const maxTextWidth = layout.width - paddingX * 2;

  ctx.save();
  ctx.clearRect(0, 0, layout.width, layout.height);
  ctx.fillStyle = style.background;
  ctx.fillRect(0, 0, layout.width, layout.height);

  if (style.pattern === 'frames') drawFrames(ctx, style, layout);
  else if (style.pattern === 'grid') drawGrid(ctx, style, layout);
  else drawHazard(ctx, style, layout);

  ctx.textBaseline = 'alphabetic';
  ctx.globalAlpha = 1;

  // 顶部小标
  ctx.font = `600 ${layout.kickerFont}px ${style.fontFamily}`;
  ctx.fillStyle = style.accent;
  drawCenteredOrLeft(ctx, style.kicker, layout, layout.kickerY);

  // 主标题
  ctx.font = `${style.titleWeight} ${layout.titleFont}px ${style.titleFamily}`;
  ctx.fillStyle = style.titleColor;
  drawCenteredOrLeft(ctx, style.title, layout, layout.titleY);

  // 副标题
  ctx.font = `400 ${layout.subtitleFont}px ${style.fontFamily}`;
  ctx.fillStyle = style.muted;
  drawCenteredOrLeft(ctx, style.subtitle, layout, layout.subtitleY);

  // 电话标签 + 大号电话号码
  ctx.font = `600 ${layout.phoneLabelFont}px ${style.fontFamily}`;
  ctx.fillStyle = style.muted;
  drawCenteredOrLeft(ctx, style.phoneLabel, layout, layout.phoneLabelY);

  const phone = formatPhoneForCard(config.phone) || '请填写手机号';
  const phoneSize = fitFontSize(
    ctx,
    phone,
    maxTextWidth,
    layout.phoneFont,
    800,
    style.fontFamily,
  );
  ctx.font = `800 ${phoneSize}px ${style.fontFamily}`;
  ctx.fillStyle = style.foreground;
  drawCenteredOrLeft(ctx, phone, layout, layout.phoneY);

  // 分隔线
  ctx.save();
  ctx.strokeStyle = style.accent;
  ctx.globalAlpha = style.pattern === 'frames' ? 0.7 : 0.45;
  ctx.lineWidth = Math.max(1, 2 * scale);
  if (layout.align === 'left') {
    ctx.beginPath();
    ctx.moveTo(x, layout.dividerY);
    ctx.lineTo(x + 120 * scale, layout.dividerY);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(layout.width / 2 - 70 * scale, layout.dividerY);
    ctx.lineTo(layout.width / 2 + 70 * scale, layout.dividerY);
    ctx.stroke();
  }
  ctx.restore();

  // 车牌标签 + 胶囊
  ctx.font = `600 ${layout.plateLabelFont}px ${style.fontFamily}`;
  ctx.fillStyle = style.muted;
  drawCenteredOrLeft(ctx, style.plateLabel, layout, layout.plateLabelY);

  const plate = (config.plate.trim() || '请填写车牌').toUpperCase();
  const pillHeight = layout.pillHeight;
  ctx.font = `800 ${layout.plateFont}px ${style.fontFamily}`;
  const plateWidth = ctx.measureText(plate).width;
  const pillWidth = Math.min(
    maxTextWidth,
    Math.max(plateWidth + 200 * scale, 560 * scale),
  );
  const pillX = layout.align === 'left' ? paddingX : (layout.width - pillWidth) / 2;

  ctx.save();
  roundRectPath(ctx, pillX, layout.pillY, pillWidth, pillHeight, 36 * scale);
  if (style.id === 'dark-luxury') {
    ctx.fillStyle = 'rgba(200, 169, 107, 0.09)';
    ctx.fill();
    ctx.strokeStyle = style.accent;
    ctx.lineWidth = Math.max(1, 2 * scale);
    ctx.stroke();
  } else {
    ctx.fillStyle = style.foreground;
    ctx.fill();
  }
  ctx.restore();

  const plateTextColor = style.id === 'dark-luxury' ? style.accent : style.background;
  const plateSize = fitFontSize(
    ctx,
    plate,
    pillWidth - 120 * scale,
    layout.plateFont,
    800,
    style.fontFamily,
  );
  ctx.font = `800 ${plateSize}px ${style.fontFamily}`;
  ctx.fillStyle = plateTextColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plate, pillX + pillWidth / 2, layout.pillY + pillHeight / 2);

  // 礼貌标语
  ctx.textBaseline = 'alphabetic';
  ctx.font = `500 ${layout.sloganFont}px ${style.fontFamily}`;
  ctx.fillStyle = style.foreground;
  const slogan = config.slogan.trim() || DEFAULT_PARKING_CONFIG.slogan;
  const lines = wrapCanvasText(ctx, slogan, maxTextWidth, 3);
  lines.forEach((line, index) => {
    drawCenteredOrLeft(ctx, line, layout, layout.sloganStartY + index * layout.sloganLineHeight);
  });

  // 底部落款
  ctx.font = `500 ${layout.footerFont}px ${style.fontFamily}`;
  ctx.fillStyle = style.muted;
  drawCenteredOrLeft(ctx, style.footer, layout, layout.footerY);

  ctx.restore();
}

/** 将配置渲染到 HTMLCanvasElement；环境无 2D 上下文时安全返回 false。 */
export function renderParkingCard(canvas: HTMLCanvasElement, config: ParkingConfig): boolean {
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return false;
  }
  if (!ctx) return false;
  try {
    drawParkingCard(
      ctx,
      config,
      canvas.width || PARKING_CARD_WIDTH,
      canvas.height || PARKING_CARD_HEIGHT,
    );
    return true;
  } catch {
    return false;
  }
}
