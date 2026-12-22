/**
 * 字符画与长文分享卡片核心算法（纯函数、无 DOM 依赖）。
 */

export interface AsciiCharsetPreset {
  id: string;
  label: string;
  /** 由亮到暗排列的字符集。 */
  charset: string;
}

export const ASCII_CHARSETS: readonly AsciiCharsetPreset[] = [
  { id: 'classic', label: '经典', charset: ' .:-=+*#%@' },
  { id: 'blocks', label: '色块', charset: ' ░▒▓█' },
  { id: 'minimal', label: '极简', charset: ' .:+#@' },
  { id: 'soft', label: '柔和', charset: ' .·:;+xX#@' },
];

export const DEFAULT_ASCII_CHARSET = ASCII_CHARSETS[0]!.charset;

export interface AsciiOptions {
  /** 输出字符列数。 */
  columns: number;
  /** 由亮到暗排列的字符集（默认经典 10 级）。 */
  charset?: string;
  /** 反色：亮暗映射翻转。 */
  invert?: boolean;
  /** 行高压缩比：字符通常比宽度高，0.5 可让画面保持原比例。 */
  rowScale?: number;
}

export interface AsciiArt {
  text: string;
  lines: string[];
  columns: number;
  rows: number;
}

export interface GrayscaleGrid {
  columns: number;
  rows: number;
  values: number[];
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** 全角/宽字符判定（CJK、假名、韩文、全角标点、常见 emoji）。 */
export function isWideChar(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  return (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0x303e) ||
    (code >= 0x3041 && code <= 0x33ff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0xa000 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe4f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x1f300 && code <= 0x1faff) ||
    (code >= 0x20000 && code <= 0x3fffd)
  );
}

/** 默认文本测量：宽字符记 1，其余记 0.5（单位与 maxWidth 一致）。 */
export function defaultMeasureWidth(text: string): number {
  let width = 0;
  for (const char of text) width += char === '\t' ? 1 : isWideChar(char) ? 1 : 0.5;
  return width;
}

const LUMINANCE_RED = 0.299;
const LUMINANCE_GREEN = 0.587;
const LUMINANCE_BLUE = 0.114;

/** 单像素亮度（0–255）；透明像素先合成到白底再计算。 */
export function pixelLuminance(r: number, g: number, b: number, a = 255): number {
  const alpha = clamp(a, 0, 255) / 255;
  const red = clamp(r, 0, 255) * alpha + 255 * (1 - alpha);
  const green = clamp(g, 0, 255) * alpha + 255 * (1 - alpha);
  const blue = clamp(b, 0, 255) * alpha + 255 * (1 - alpha);
  return LUMINANCE_RED * red + LUMINANCE_GREEN * green + LUMINANCE_BLUE * blue;
}

/**
 * 灰度到字符映射：字符集按「由亮到暗」排列，
 * 255（白）映射到第一个字符，0（黑）映射到最后一个字符；invert 时翻转。
 */
export function grayToChar(gray: number, charset: string, invert = false): string {
  const symbols = Array.from(charset);
  if (symbols.length === 0) throw new Error('字符集不能为空');
  const value = clamp(gray, 0, 255);
  const position = Math.min(symbols.length - 1, Math.floor((1 - value / 255) * symbols.length));
  const index = invert ? symbols.length - 1 - position : position;
  return symbols[index]!;
}

/** 将 RGBA 像素区域平均降采样为灰度网格。 */
export function sampleGrayscale(
  pixels: Uint8ClampedArray | readonly number[],
  width: number,
  height: number,
  columns: number,
  rowScale = 0.5,
): GrayscaleGrid {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error('图片宽高必须为正整数');
  }
  if (!Number.isInteger(columns) || columns < 1) throw new Error('输出列数必须为正整数');
  if (!Number.isFinite(rowScale) || rowScale <= 0) throw new Error('行高比例必须大于 0');
  if (!(pixels.length >= width * height * 4)) throw new Error('像素数据长度不足');

  const rows = Math.max(1, Math.round((height / width) * columns * rowScale));
  const values: number[] = [];

  for (let row = 0; row < rows; row += 1) {
    const y0 = Math.min(height - 1, Math.floor((row * height) / rows));
    const y1 = Math.max(y0 + 1, Math.min(height, Math.floor(((row + 1) * height) / rows)));

    for (let column = 0; column < columns; column += 1) {
      const x0 = Math.min(width - 1, Math.floor((column * width) / columns));
      const x1 = Math.max(x0 + 1, Math.min(width, Math.floor(((column + 1) * width) / columns)));

      let total = 0;
      let count = 0;
      for (let y = y0; y < y1; y += 1) {
        for (let x = x0; x < x1; x += 1) {
          const offset = (y * width + x) * 4;
          total += pixelLuminance(
            pixels[offset] ?? 0,
            pixels[offset + 1] ?? 0,
            pixels[offset + 2] ?? 0,
            pixels[offset + 3] ?? 255,
          );
          count += 1;
        }
      }
      values.push(total / Math.max(1, count));
    }
  }

  return { columns, rows, values };
}

/** 将 RGBA 图片转换为字符画。 */
export function imageToAscii(
  pixels: Uint8ClampedArray | readonly number[],
  width: number,
  height: number,
  options: AsciiOptions,
): AsciiArt {
  const charset = options.charset ?? DEFAULT_ASCII_CHARSET;
  if (Array.from(charset).length === 0) throw new Error('字符集不能为空');
  const grid = sampleGrayscale(pixels, width, height, options.columns, options.rowScale ?? 0.5);
  const lines: string[] = [];

  for (let row = 0; row < grid.rows; row += 1) {
    let line = '';
    for (let column = 0; column < grid.columns; column += 1) {
      line += grayToChar(grid.values[row * grid.columns + column]!, charset, options.invert ?? false);
    }
    lines.push(line);
  }

  return {
    text: lines.join('\n'),
    lines,
    columns: grid.columns,
    rows: grid.rows,
  };
}

interface TextToken {
  text: string;
  isSpace: boolean;
}

function tokenize(paragraph: string): TextToken[] {
  const tokens: TextToken[] = [];
  let word = '';
  const flushWord = () => {
    if (word) {
      tokens.push({ text: word, isSpace: false });
      word = '';
    }
  };

  for (const char of paragraph) {
    if (/\s/u.test(char)) {
      flushWord();
      tokens.push({ text: ' ', isSpace: true });
    } else if (isWideChar(char)) {
      flushWord();
      tokens.push({ text: char, isSpace: false });
    } else {
      word += char;
    }
  }
  flushWord();
  return tokens;
}

function wrapParagraph(
  paragraph: string,
  maxWidth: number,
  measure: (text: string) => number,
): string[] {
  const lines: string[] = [];
  let line = '';
  let lineWidth = 0;
  const spaceWidth = measure(' ');

  const pushLine = () => {
    lines.push(line.replace(/\s+$/u, ''));
    line = '';
    lineWidth = 0;
  };

  for (const token of tokenize(paragraph)) {
    if (token.isSpace) {
      if (line === '') continue;
      if (lineWidth + spaceWidth <= maxWidth) {
        line += ' ';
        lineWidth += spaceWidth;
      } else {
        pushLine();
      }
      continue;
    }

    const tokenWidth = measure(token.text);
    if (lineWidth + tokenWidth <= maxWidth) {
      line += token.text;
      lineWidth += tokenWidth;
      continue;
    }

    if (line !== '') pushLine();

    if (tokenWidth <= maxWidth) {
      line = token.text;
      lineWidth = tokenWidth;
      continue;
    }

    // 单个词比整行还宽：按字符硬换行，确保不会丢字。
    let chunk = '';
    let chunkWidth = 0;
    for (const char of token.text) {
      const charWidth = measure(char);
      if (chunk !== '' && chunkWidth + charWidth > maxWidth) {
        lines.push(chunk);
        chunk = '';
        chunkWidth = 0;
      }
      chunk += char;
      chunkWidth += charWidth;
    }
    line = chunk;
    lineWidth = chunkWidth;
  }

  if (line !== '' || lines.length === 0) lines.push(line.replace(/\s+$/u, ''));
  return lines;
}

/**
 * 中英文混排自动换行：
 * - 英文单词尽量不拆，超长单词按字符硬换行；
 * - 中文等宽字符可逐字断行；
 * - 保留显式换行与空段落，行尾空白会被裁掉；
 * - `measure` 可注入 canvas measureText 以实现真实字宽测量。
 */
export function wrapText(
  text: string,
  maxWidth: number,
  measure: (text: string) => number = defaultMeasureWidth,
): string[] {
  if (!Number.isFinite(maxWidth) || maxWidth <= 0) {
    throw new Error('自动换行的最大宽度必须大于 0');
  }

  const normalized = text.replace(/\r\n?/g, '\n');
  const lines: string[] = [];
  for (const paragraph of normalized.split('\n')) {
    if (paragraph === '') {
      lines.push('');
      continue;
    }
    lines.push(...wrapParagraph(paragraph, maxWidth, measure));
  }
  return lines;
}
