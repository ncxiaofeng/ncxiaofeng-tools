import { describe, expect, it } from 'vitest';
import {
  ASCII_CHARSETS,
  DEFAULT_ASCII_CHARSET,
  defaultMeasureWidth,
  grayToChar,
  imageToAscii,
  isWideChar,
  pixelLuminance,
  sampleGrayscale,
  wrapText,
} from './textImage';

const CLASSIC = ' .:-=+*#%@';
const measureLength = (text: string) => text.length;

function makePixels(
  width: number,
  height: number,
  colorAt: (x: number, y: number) => readonly [number, number, number, number?],
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b, a = 255] = colorAt(x, y);
      const offset = (y * width + x) * 4;
      data[offset] = r;
      data[offset + 1] = g;
      data[offset + 2] = b;
      data[offset + 3] = a;
    }
  }
  return data;
}

describe('text-image 灰度与字符映射', () => {
  it('字符集按由亮到暗排列：白→首字符、黑→末字符', () => {
    expect(DEFAULT_ASCII_CHARSET).toBe(CLASSIC);
    expect(grayToChar(255, CLASSIC)).toBe(' ');
    expect(grayToChar(0, CLASSIC)).toBe('@');
    expect(grayToChar(128, CLASSIC)).toBe('=');
    expect(grayToChar(200, CLASSIC)).toBe(':');
    expect(grayToChar(51, CLASSIC)).toBe('%');
  });

  it('反色翻转亮暗映射，边界与越界值安全收敛', () => {
    expect(grayToChar(255, CLASSIC, true)).toBe('@');
    expect(grayToChar(0, CLASSIC, true)).toBe(' ');
    expect(grayToChar(128, CLASSIC, true)).toBe('+');
    expect(grayToChar(-20, CLASSIC)).toBe('@');
    expect(grayToChar(999, CLASSIC)).toBe(' ');
    expect(grayToChar(Number.NaN, CLASSIC)).toBe('@');
    expect(grayToChar(0, 'AB')).toBe('B');
    expect(grayToChar(255, 'AB')).toBe('A');
    expect(grayToChar(128, 'AB')).toBe('A');
    expect(() => grayToChar(128, '')).toThrow(/不能为空/);
  });

  it('预设字符集不少于 4 套且均非空', () => {
    expect(ASCII_CHARSETS.length).toBeGreaterThanOrEqual(4);
    for (const preset of ASCII_CHARSETS) {
      expect(Array.from(preset.charset).length).toBeGreaterThanOrEqual(5);
      expect(preset.label.length).toBeGreaterThan(0);
    }
    expect(new Set(ASCII_CHARSETS.map((preset) => preset.id)).size).toBe(ASCII_CHARSETS.length);
  });

  it('像素亮度使用 Rec.601 权重，透明像素合成到白底', () => {
    expect(pixelLuminance(0, 0, 0)).toBe(0);
    expect(pixelLuminance(255, 255, 255)).toBeCloseTo(255, 6);
    expect(pixelLuminance(255, 0, 0)).toBeCloseTo(0.299 * 255, 6);
    expect(pixelLuminance(0, 0, 0, 0)).toBe(255);
    expect(pixelLuminance(0, 0, 0, 128)).toBeCloseTo((1 - 128 / 255) * 255, 6);
  });

  it('宽字符判定与默认文本宽度', () => {
    expect(isWideChar('中')).toBe(true);
    expect(isWideChar('A')).toBe(false);
    expect(isWideChar('，')).toBe(true);
    expect(defaultMeasureWidth('中文')).toBe(2);
    expect(defaultMeasureWidth('ab')).toBe(1);
    expect(defaultMeasureWidth('a中')).toBe(1.5);
    expect(defaultMeasureWidth('a b')).toBe(1.5);
  });
});

describe('text-image 采样与字符画输出', () => {
  it('区域平均降采样并保持输入宽高比', () => {
    const pixels = makePixels(4, 2, (x) => (x < 2 ? [0, 0, 0] : [255, 255, 255]));
    const grid = sampleGrayscale(pixels, 4, 2, 2, 1);
    expect(grid.columns).toBe(2);
    expect(grid.rows).toBe(1);
    expect(grid.values).toHaveLength(2);
    expect(grid.values[0]).toBe(0);
    expect(grid.values[1]).toBe(255);

    const tall = sampleGrayscale(pixels, 4, 2, 2, 0.5);
    expect(tall.rows).toBe(Math.round((2 / 4) * 2 * 0.5));
  });

  it('imageToAscii 输出行数、列数与换行文本', () => {
    const pixels = makePixels(2, 2, (x) => (x === 0 ? [0, 0, 0] : [255, 255, 255]));
    const art = imageToAscii(pixels, 2, 2, { columns: 2, rowScale: 1, charset: CLASSIC });
    expect(art.columns).toBe(2);
    expect(art.rows).toBe(2);
    expect(art.lines).toEqual(['@ ', '@ ']);
    expect(art.text).toBe('@ \n@ ');

    const inverted = imageToAscii(pixels, 2, 2, { columns: 2, rowScale: 1, invert: true });
    expect(inverted.lines).toEqual([' @', ' @']);

    const blocks = imageToAscii(pixels, 2, 2, { columns: 2, rowScale: 1, charset: ' ░▒▓█' });
    expect(blocks.lines).toEqual(['█ ', '█ ']);
  });

  it('非法入参给出明确错误', () => {
    const pixels = new Uint8ClampedArray(16);
    expect(() => imageToAscii(pixels, 2, 2, { columns: 0 })).toThrow(/列数/);
    expect(() => imageToAscii(pixels, 2, 2, { columns: 2, charset: '' })).toThrow(/不能为空/);
    expect(() => sampleGrayscale(new Uint8ClampedArray(4), 2, 2, 2)).toThrow(/长度不足/);
    expect(() => sampleGrayscale(pixels, 2, 2, 2, 0)).toThrow(/行高比例/);
  });
});

describe('text-image 中英文自动换行', () => {
  it('中文按字断行', () => {
    expect(wrapText('中文自动换行测试', 3, measureLength)).toEqual(['中文自', '动换行', '测试']);
  });

  it('英文按单词断行，不拆完整单词', () => {
    expect(wrapText('hello world foo', 5, measureLength)).toEqual(['hello', 'world', 'foo']);
    expect(wrapText('hello world', 5, measureLength)).toEqual(['hello', 'world']);
  });

  it('中英文混排保持单词完整并正确换行', () => {
    expect(wrapText('你好 world 世界', 5, measureLength)).toEqual(['你好', 'world', '世界']);
  });

  it('超长单词按字符硬换行且不丢字', () => {
    const lines = wrapText('abcdefghij', 4, measureLength);
    expect(lines).toEqual(['abcd', 'efgh', 'ij']);
    expect(lines.join('')).toBe('abcdefghij');
  });

  it('保留显式换行与空段落，裁掉行尾空白与行首空白', () => {
    expect(wrapText('第一行\n\n第二行', 10, measureLength)).toEqual(['第一行', '', '第二行']);
    expect(wrapText('hello   ', 5, measureLength)).toEqual(['hello']);
    expect(wrapText('   hello', 10, measureLength)).toEqual(['hello']);
    expect(wrapText('', 10, measureLength)).toEqual(['']);
  });

  it('未传入 measure 时使用默认半角/全角宽度', () => {
    expect(wrapText('中文ab', 2)).toEqual(['中文', 'ab']);
    expect(wrapText('abcd efgh', 2.5)).toEqual(['abcd', 'efgh']);
  });

  it('支持注入真实 measure，且 maxWidth 非法时报错', () => {
    const measure = (text: string) => defaultMeasureWidth(text) * 10;
    expect(wrapText('abcd efgh', 25, measure)).toEqual(['abcd', 'efgh']);
    expect(() => wrapText('abc', 0)).toThrow(/最大宽度/);
    expect(() => wrapText('abc', Number.NaN)).toThrow(/最大宽度/);
    expect(() => wrapText('abc', -1)).toThrow(/最大宽度/);
  });
});
