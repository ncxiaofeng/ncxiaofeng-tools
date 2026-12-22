/**
 * 拼豆图纸核心算法（纯函数、无 DOM 依赖）。
 *
 * - 内置 48 色经典拼豆色板，每色含色号、中文名与 RGB；
 * - 按 CIE Lab 色差做最近色匹配，比直接 RGB 欧氏距离更符合人眼感知；
 * - 区域平均降采样后再匹配，避免噪点导致图纸杂乱；
 * - 输出每色颗数清单，便于备豆。
 */

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface Lab {
  l: number;
  a: number;
  b: number;
}

export interface PerlerColor extends RGB {
  /** 拼豆色号，如 A01 / B02。 */
  code: string;
  /** 中文色名。 */
  name: string;
  /** #RRGGBB。 */
  hex: string;
}

export interface PerlerColorCount extends PerlerColor {
  count: number;
}

export interface PerlerPattern {
  columns: number;
  rows: number;
  /** 行优先的格子色号（长度 = columns * rows）。 */
  cells: PerlerColor[];
  /** 各色号颗数统计（按颗数降序、同颗数按色号升序）。 */
  counts: PerlerColorCount[];
}

export const MIN_GRID_WIDTH = 16;
export const MAX_GRID_WIDTH = 80;
export const DEFAULT_GRID_WIDTH = 29;

function rgbFromHex(hex: string): RGB {
  const normalized = hex.replace('#', '');
  const value = Number.parseInt(normalized, 16);
  return {
    r: (value >> 16) & 0xff,
    g: (value >> 8) & 0xff,
    b: value & 0xff,
  };
}

/** 经典 48 色拼豆色板（A/B/C 三组，每组 16 色）。 */
const PALETTE_SOURCE: readonly (readonly [string, string, string])[] = [
  // A 组：基础色
  ['A01', '纯白', '#FFFFFF'],
  ['A02', '奶油', '#FFF4D6'],
  ['A03', '柠檬黄', '#FFE24A'],
  ['A04', '亮橙', '#FF8A1F'],
  ['A05', '正红', '#E5322D'],
  ['A06', '桃粉', '#F58AA8'],
  ['A07', '葡萄紫', '#6B3FA0'],
  ['A08', '宝蓝', '#2C5FD6'],
  ['A09', '天蓝', '#5BB8F2'],
  ['A10', '草绿', '#2FA84F'],
  ['A11', '嫩绿', '#9ADB5A'],
  ['A12', '栗棕', '#7A4A24'],
  ['A13', '深炭黑', '#17171A'],
  ['A14', '中灰', '#8B8F98'],
  ['A15', '深灰', '#4A4F58'],
  ['A16', '米白', '#F2E8D5'],
  // B 组：高明度与粉彩
  ['B01', '浅黄', '#FFF2A8'],
  ['B02', '金黄', '#F6C21C'],
  ['B03', '杏橙', '#F9B26B'],
  ['B04', '珊瑚', '#FF6B5E'],
  ['B05', '玫红', '#D92C68'],
  ['B06', '樱花粉', '#FFC2D4'],
  ['B07', '淡紫', '#B9A0E8'],
  ['B08', '靛蓝', '#3448A6'],
  ['B09', '雾蓝', '#A8C8E8'],
  ['B10', '薄荷', '#A8E6CF'],
  ['B11', '苹果绿', '#5EBD3E'],
  ['B12', '橄榄绿', '#7E8C3A'],
  ['B13', '焦糖', '#B0662E'],
  ['B14', '深咖', '#4F3324'],
  ['B15', '银灰', '#C9CED6'],
  ['B16', '石墨黑', '#2B2D33'],
  // C 组：低饱和与大地色
  ['C01', '象牙白', '#FFFDF5'],
  ['C02', '沙黄', '#E8C87A'],
  ['C03', '南瓜', '#E8792E'],
  ['C04', '赭红', '#B7352D'],
  ['C05', '酒红', '#7A1F2B'],
  ['C06', '豆沙', '#C97B7B'],
  ['C07', '丁香紫', '#C7B2D9'],
  ['C08', '藏青', '#1E2A52'],
  ['C09', '湖蓝', '#2C9DB5'],
  ['C10', '青绿', '#1D8A7A'],
  ['C11', '抹茶绿', '#B5C77A'],
  ['C12', '森林绿', '#245C3A'],
  ['C13', '浅咖', '#A9825C'],
  ['C14', '巧克力', '#5A3A2A'],
  ['C15', '炭灰', '#3F444D'],
  ['C16', '纯黑', '#000000'],
];

export const PERLER_PALETTE: readonly PerlerColor[] = PALETTE_SOURCE.map(([code, name, hex]) => ({
  code,
  name,
  hex,
  ...rgbFromHex(hex),
}));

export const PALETTE_MIN_COLORS = 36;

export function rgbToHex({ r, g, b }: RGB): string {
  const channel = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`.toUpperCase();
}

export function hexToRgb(hex: string): RGB {
  const normalized = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) throw new Error(`无效的 HEX 色值：${hex}`);
  return rgbFromHex(normalized);
}

/** sRGB → CIE L*a*b*（D65 白点）。 */
export function rgbToLab({ r, g, b }: RGB): Lab {
  const linear = (value: number) => {
    const channel = Math.max(0, Math.min(255, value)) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };
  const red = linear(r);
  const green = linear(g);
  const blue = linear(b);

  const x = (0.4124564 * red + 0.3575761 * green + 0.1804375 * blue) / 0.95047;
  const y = 0.2126729 * red + 0.7151522 * green + 0.072175 * blue;
  const z = (0.0193339 * red + 0.119192 * green + 0.9503041 * blue) / 1.08883;

  const f = (value: number) => (value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    l: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

const paletteLabCache = new WeakMap<
  readonly PerlerColor[],
  readonly { color: PerlerColor; lab: Lab }[]
>();

function paletteWithLabs(
  palette: readonly PerlerColor[],
): readonly { color: PerlerColor; lab: Lab }[] {
  const cached = paletteLabCache.get(palette);
  if (cached) return cached;
  const prepared = palette.map((color) => ({ color, lab: rgbToLab(color) }));
  paletteLabCache.set(palette, prepared);
  return prepared;
}

/** 两个颜色之间的 CIE76 Lab 色差（ΔE）。 */
export function colorDistance(first: RGB, second: RGB): number {
  const a = rgbToLab(first);
  const b = rgbToLab(second);
  return Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b);
}

/** 在给定色板中查找人眼感知最近的拼豆色。 */
export function nearestPaletteColor(
  rgb: RGB,
  palette: readonly PerlerColor[] = PERLER_PALETTE,
): PerlerColor {
  if (palette.length === 0) throw new Error('拼豆色板不能为空');
  const lab = rgbToLab(rgb);
  let best = palette[0]!;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const entry of paletteWithLabs(palette)) {
    const delta = Math.hypot(
      lab.l - entry.lab.l,
      lab.a - entry.lab.a,
      lab.b - entry.lab.b,
    );
    if (delta < bestDistance) {
      bestDistance = delta;
      best = entry.color;
    }
  }
  return best;
}

/** 按原图宽高比计算网格行数（至少 1 行）。 */
export function computeGridRows(width: number, height: number, columns: number): number {
  if (!Number.isInteger(columns) || columns < 1) throw new Error('网格宽度必须为正整数');
  if (!(width > 0) || !(height > 0)) throw new Error('图片宽高必须大于 0');
  return Math.max(1, Math.round((height / width) * columns));
}

function clampIndex(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * 将 RGBA 像素区域平均降采样为 `columns × rows` 的 RGB 网格。
 * 透明像素会先合成到白底，避免透明区域在色板匹配时变成黑色。
 */
export function sampleImageToGrid(
  pixels: Uint8ClampedArray | readonly number[],
  width: number,
  height: number,
  columns: number,
): RGB[] {
  if (!(width > 0) || !(height > 0) || !Number.isInteger(width) || !Number.isInteger(height)) {
    throw new Error('图片宽高必须为正整数');
  }
  if (!Number.isInteger(columns) || columns < 1) throw new Error('网格宽度必须为正整数');
  if (pixels.length < width * height * 4) throw new Error('像素数据长度不足');

  const rows = computeGridRows(width, height, columns);
  const grid: RGB[] = [];

  for (let row = 0; row < rows; row += 1) {
    const y0 = Math.min(height - 1, Math.floor((row * height) / rows));
    const y1 = Math.max(y0 + 1, Math.min(height, Math.floor(((row + 1) * height) / rows)));

    for (let column = 0; column < columns; column += 1) {
      const x0 = Math.min(width - 1, Math.floor((column * width) / columns));
      const x1 = Math.max(x0 + 1, Math.min(width, Math.floor(((column + 1) * width) / columns)));

      let red = 0;
      let green = 0;
      let blue = 0;
      let count = 0;

      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const offset = (y * width + x) * 4;
          const alpha = (pixels[offset + 3] ?? 255) / 255;
          const r = pixels[offset] ?? 0;
          const g = pixels[offset + 1] ?? 0;
          const b = pixels[offset + 2] ?? 0;
          red += r * alpha + 255 * (1 - alpha);
          green += g * alpha + 255 * (1 - alpha);
          blue += b * alpha + 255 * (1 - alpha);
          count += 1;
        }
      }

      grid.push({
        r: Math.round(red / Math.max(1, count)),
        g: Math.round(green / Math.max(1, count)),
        b: Math.round(blue / Math.max(1, count)),
      });
    }
  }

  return grid;
}

/** 统计行优先色号列表中各色号的颗数（按颗数降序、同颗数按色号升序）。 */
export function countPerlerColors(cells: readonly PerlerColor[]): PerlerColorCount[] {
  const counts = new Map<string, PerlerColorCount>();
  for (const cell of cells) {
    const existing = counts.get(cell.code);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(cell.code, { ...cell, count: 1 });
    }
  }
  return [...counts.values()].sort(
    (first, second) => second.count - first.count || first.code.localeCompare(second.code),
  );
}

/** 生成拼豆图纸：区域均色 → 最近色匹配 → 每色颗数清单。 */
export function buildPerlerPattern(
  pixels: Uint8ClampedArray | readonly number[],
  width: number,
  height: number,
  columns: number,
  palette: readonly PerlerColor[] = PERLER_PALETTE,
): PerlerPattern {
  if (palette.length === 0) throw new Error('拼豆色板不能为空');
  const rows = computeGridRows(width, height, columns);
  const sampled = sampleImageToGrid(pixels, width, height, columns);
  const cells = sampled.map((rgb) => nearestPaletteColor(rgb, palette));
  return {
    columns,
    rows,
    cells,
    counts: countPerlerColors(cells),
  };
}

/** 将用户输入限制在 16–80 的合法网格宽度范围内。 */
export function clampGridWidth(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_GRID_WIDTH;
  return clampIndex(Math.round(value), MIN_GRID_WIDTH, MAX_GRID_WIDTH);
}
