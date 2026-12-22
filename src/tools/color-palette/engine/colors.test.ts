import { describe, expect, it } from 'vitest';
import {
  extractDominantColors,
  formatHsl,
  formatOklch,
  hexToHsl,
  hexToOklch,
  hslToRgb,
  oklchToRgb,
  parseHex,
  rgbToHex,
  rgbToHsl,
  rgbToOklch,
  searchTraditionalColors,
} from './colors';
import { TRADITIONAL_COLORS } from './traditionalColors';

describe('color-palette 色彩空间转换', () => {
  it('HEX ↔ RGB 支持 3/6 位与大小写', () => {
    expect(parseHex('#FF461F')).toEqual({ r: 255, g: 70, b: 31 });
    expect(parseHex('f0a')).toEqual({ r: 255, g: 0, b: 170 });
    expect(parseHex('not-a-color')).toBeNull();
    expect(rgbToHex({ r: 255, g: 70, b: 31 })).toBe('#FF461F');
    expect(rgbToHex({ r: 0, g: 128, b: 255 })).toBe('#0080FF');
  });

  it('RGB ↔ HSL 精度断言与往返一致性', () => {
    expect(rgbToHsl({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 100, l: 50 });
    expect(rgbToHsl({ r: 0, g: 255, b: 0 })).toEqual({ h: 120, s: 100, l: 50 });
    expect(rgbToHsl({ r: 0, g: 0, b: 255 })).toEqual({ h: 240, s: 100, l: 50 });
    const grey = rgbToHsl({ r: 128, g: 128, b: 128 });
    expect(grey.h).toBe(0);
    expect(grey.s).toBe(0);
    expect(grey.l).toBeCloseTo(50.196, 2);
    expect(formatHsl(hexToHsl('#FF461F')!)).toBe('hsl(10, 100%, 56%)');

    for (const hex of ['#FF461F', '#9D2933', '#2E8E9E', '#BBA863', '#E4C6D0', '#50616D']) {
      expect(rgbToHex(hslToRgb(hexToHsl(hex)!))).toBe(hex);
    }
  });

  it('RGB ↔ OKLCH 精度断言与往返一致性', () => {
    const red = rgbToOklch({ r: 255, g: 0, b: 0 });
    expect(red.l).toBeCloseTo(0.6280, 3);
    expect(red.c).toBeCloseTo(0.2577, 3);
    expect(red.h).toBeCloseTo(29.23, 1);
    expect(formatOklch(red)).toBe('oklch(62.8% 0.258 29)');

    const blue = hexToOklch('#0000FF')!;
    expect(blue.l).toBeCloseTo(0.4520, 3);
    expect(blue.c).toBeCloseTo(0.3132, 3);
    expect(blue.h).toBeCloseTo(264.05, 1);

    expect(hexToOklch('#FFFFFF')!.l).toBeCloseTo(1, 5);
    expect(hexToOklch('#FFFFFF')!.c).toBeCloseTo(0, 5);
    expect(hexToOklch('#000000')!.l).toBeCloseTo(0, 5);

    for (const hex of ['#FF461F', '#9D2933', '#2E8E9E', '#BBA863', '#E4C6D0', '#50616D']) {
      expect(rgbToHex(oklchToRgb(hexToOklch(hex)!))).toBe(hex);
    }
  });

  it('从 RGBA 像素提取 6 色主调色板', () => {
    const pixels = new Uint8ClampedArray(16 * 4);
    for (let i = 0; i < 16; i += 1) {
      const color = i < 8 ? [255, 70, 31] : i < 12 ? [46, 142, 158] : [255, 255, 255];
      pixels.set([color[0]!, color[1]!, color[2]!, 255], i * 4);
    }
    const palette = extractDominantColors(pixels, 6);
    expect(palette.length).toBe(3);
    expect(palette[0]).toBe('#FF461F');
    expect(palette).toContain('#2E8E9E');
    expect(palette).toContain('#FFFFFF');
  });
});

describe('中日传统色离线词库检索', () => {
  it('内置 ≥ 48 种经典中日传统色且 HEX 全部合法', () => {
    expect(TRADITIONAL_COLORS.length).toBeGreaterThanOrEqual(48);
    expect(new Set(TRADITIONAL_COLORS.map((c) => c.name + c.origin)).size).toBe(TRADITIONAL_COLORS.length);
    for (const color of TRADITIONAL_COLORS) {
      expect(parseHex(color.hex)).not.toBeNull();
      expect(color.reading.length).toBeGreaterThan(0);
    }
    expect(TRADITIONAL_COLORS.some((c) => c.origin === 'cn')).toBe(true);
    expect(TRADITIONAL_COLORS.some((c) => c.origin === 'jp')).toBe(true);
  });

  it('支持中文名、拼音/假名、HEX、色系与来源筛选', () => {
    expect(searchTraditionalColors(TRADITIONAL_COLORS, '朱砂').map((c) => c.name)).toEqual(['朱砂']);
    expect(searchTraditionalColors(TRADITIONAL_COLORS, 'zhū').map((c) => c.name)).toContain('朱砂');
    expect(searchTraditionalColors(TRADITIONAL_COLORS, 'さくら').map((c) => c.name)).toEqual(['桜色']);
    expect(searchTraditionalColors(TRADITIONAL_COLORS, '#1661AB').map((c) => c.name)).toEqual(['瑠璃色']);
    expect(searchTraditionalColors(TRADITIONAL_COLORS, '', { family: '青蓝' }).every((c) => c.family === '青蓝')).toBe(true);
    expect(searchTraditionalColors(TRADITIONAL_COLORS, '', { origin: 'jp' }).every((c) => c.origin === 'jp')).toBe(true);
    expect(searchTraditionalColors(TRADITIONAL_COLORS, '中国').length).toBeGreaterThan(0);
  });
});
