/**
 * 色彩空间转换与主调色板提取纯函数（无 DOM 依赖，可脱离浏览器单测）。
 * 支持 HEX ↔ RGB ↔ HSL ↔ OKLCH（Björn Ottosson OKLab 标准矩阵）。
 */

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface HSL {
  h: number;
  s: number;
  l: number;
}

export interface OKLCH {
  l: number;
  c: number;
  h: number;
}

export type ColorFamily = '红' | '橙黄' | '绿' | '青蓝' | '紫' | '黑白灰';

export interface TraditionalColor {
  name: string;
  /** 拼音或日文假名 */
  reading: string;
  origin: 'cn' | 'jp';
  hex: string;
  family: ColorFamily;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function parseHex(input: string): RGB | null {
  const hex = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    return {
      r: parseInt(hex[0]! + hex[0]!, 16),
      g: parseInt(hex[1]! + hex[1]!, 16),
      b: parseInt(hex[2]! + hex[2]!, 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
    };
  }
  return null;
}

export function rgbToHex({ r, g, b }: RGB): string {
  const toHex = (value: number) => clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  const l = (max + min) / 2;
  if (delta === 0) return { h: 0, s: 0, l: l * 100 };

  const s = delta / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (max === rn) h = ((gn - bn) / delta) % 6;
  else if (max === gn) h = (bn - rn) / delta + 2;
  else h = (rn - gn) / delta + 4;
  h *= 60;
  if (h < 0) h += 360;
  return { h, s: s * 100, l: l * 100 };
}

export function hslToRgb({ h, s, l }: HSL): RGB {
  const hn = ((h % 360) + 360) % 360;
  const sn = clamp(s, 0, 100) / 100;
  const ln = clamp(l, 0, 100) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hn < 60) [r, g, b] = [c, x, 0];
  else if (hn < 120) [r, g, b] = [x, c, 0];
  else if (hn < 180) [r, g, b] = [0, c, x];
  else if (hn < 240) [r, g, b] = [0, x, c];
  else if (hn < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255),
  };
}

function srgbToLinear(value: number): number {
  const v = value / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(value: number): number {
  const v = clamp(value, 0, 1);
  return (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255;
}

export function rgbToOklch({ r, g, b }: RGB): OKLCH {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const c = Math.sqrt(a * a + bb * bb);
  let h = (Math.atan2(bb, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: L, c, h: c < 1e-6 ? 0 : h };
}

export function oklchToRgb({ l, c, h }: OKLCH): RGB {
  const rad = (h * Math.PI) / 180;
  const a = c * Math.cos(rad);
  const bb = c * Math.sin(rad);

  const l_ = l + 0.3963377774 * a + 0.2158037573 * bb;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * bb;
  const s_ = l - 0.0894841775 * a - 1.291485548 * bb;

  const l3 = l_ ** 3;
  const m3 = m_ ** 3;
  const s3 = s_ ** 3;

  return {
    r: Math.round(clamp(linearToSrgb(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3), 0, 255)),
    g: Math.round(clamp(linearToSrgb(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3), 0, 255)),
    b: Math.round(clamp(linearToSrgb(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3), 0, 255)),
  };
}

export function hexToHsl(hex: string): HSL | null {
  const rgb = parseHex(hex);
  return rgb ? rgbToHsl(rgb) : null;
}

export function hexToOklch(hex: string): OKLCH | null {
  const rgb = parseHex(hex);
  return rgb ? rgbToOklch(rgb) : null;
}

export function formatHsl({ h, s, l }: HSL): string {
  return `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)`;
}

export function formatOklch({ l, c, h }: OKLCH): string {
  return `oklch(${(l * 100).toFixed(1)}% ${c.toFixed(3)} ${Math.round(h)})`;
}

/** 从像素 RGBA 数据中提取 count 个高频主色（量化分桶 + 饱和度加权）。 */
export function extractDominantColors(
  pixels: Uint8ClampedArray | Uint8Array,
  count = 6,
  step = 4,
): string[] {
  const buckets = new Map<number, { r: number; g: number; b: number; weight: number }>();
  for (let i = 0; i + 3 < pixels.length; i += step * 4) {
    const r = pixels[i]!;
    const g = pixels[i + 1]!;
    const b = pixels[i + 2]!;
    const alpha = pixels[i + 3]!;
    if (alpha < 128) continue;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const saturation = max === 0 ? 0 : (max - min) / max;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const entry = buckets.get(key) ?? { r: 0, g: 0, b: 0, weight: 0 };
    const weight = 1 + saturation * 0.8;
    entry.r += r * weight;
    entry.g += g * weight;
    entry.b += b * weight;
    entry.weight += weight;
    buckets.set(key, entry);
  }

  const ranked = Array.from(buckets.values())
    .sort((a, b) => b.weight - a.weight)
    .map((entry) => rgbToHex({ r: entry.r / entry.weight, g: entry.g / entry.weight, b: entry.b / entry.weight }));

  const unique: string[] = [];
  for (const hex of ranked) {
    if (!unique.includes(hex)) unique.push(hex);
    if (unique.length >= count) break;
  }
  return unique;
}

/** 按名称 / 拼音假名 / HEX / 色系 / 来源检索传统色库。 */
export function searchTraditionalColors(
  colors: readonly TraditionalColor[],
  query: string,
  options: { family?: ColorFamily | '全部'; origin?: 'cn' | 'jp' | 'all' } = {},
): TraditionalColor[] {
  const needle = query.trim().toLowerCase();
  const { family = '全部', origin = 'all' } = options;
  return colors.filter((color) => {
    if (family !== '全部' && color.family !== family) return false;
    if (origin !== 'all' && color.origin !== origin) return false;
    if (!needle) return true;
    return (
      color.name.toLowerCase().includes(needle) ||
      color.reading.toLowerCase().includes(needle) ||
      color.hex.toLowerCase().includes(needle) ||
      color.family.includes(needle) ||
      (origin === 'all' && (needle === '中国' || needle === 'cn') && color.origin === 'cn') ||
      (origin === 'all' && (needle === '日本' || needle === 'jp') && color.origin === 'jp')
    );
  });
}
