/**
 * 幻影坦克（Mirage Tank）核心像素合成算法（纯函数、无 DOM 依赖）。
 *
 * 数学约定：
 * - 表图亮度映射到高亮区间 `[topMin, 255]`，里图亮度映射到暗部区间 `[0, bottomMax]`；
 * - 必须满足 `topMin >= bottomMax`，因此任意像素恒有 `L_top >= L_bottom`；
 * - `alpha = clamp(255 - L_top + L_bottom, 0, 255)`，保证 alpha 合法且不截断信息；
 * - `gray = alpha === 0 ? 0 : round(L_bottom * 255 / alpha)`。
 *
 * 这样在纯白背景上合成结果约等于表图，在纯黑背景上约等于里图。
 */

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface RGBA extends RGB {
  a: number;
}

export interface MirageOptions {
  /** 表图最低亮度，映射到 [topMin, 255]。 */
  topMin: number;
  /** 里图最高亮度，映射到 [0, bottomMax]。 */
  bottomMax: number;
}

export type PreviewBackground = 'white' | 'black';

export const DEFAULT_MIRAGE_OPTIONS: MirageOptions = {
  topMin: 200,
  bottomMax: 100,
};

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function clampByte(value: number): number {
  return clamp(value, 0, 255);
}

/** 校验区间参数；不满足 topMin >= bottomMax 时拒绝合成，避免 alpha 越界。 */
export function validateMirageOptions(options: MirageOptions): void {
  const { topMin, bottomMax } = options;
  if (!Number.isFinite(topMin) || !Number.isFinite(bottomMax)) {
    throw new Error('亮度区间参数必须是有效数字');
  }
  if (topMin < 0 || topMin > 255 || bottomMax < 0 || bottomMax > 255) {
    throw new Error('亮度区间必须位于 0–255 之间');
  }
  if (topMin < bottomMax) {
    throw new Error('表图最低亮度 topMin 必须大于等于里图最高亮度 bottomMax');
  }
}

/** 感知亮度（Rec.601），返回 0–255 的浮点值。 */
export function luminance(rgb: RGB): number {
  return 0.299 * clampByte(rgb.r) + 0.587 * clampByte(rgb.g) + 0.114 * clampByte(rgb.b);
}

/** 将表图亮度线性映射到 [topMin, 255]，绝不会被上下截断。 */
export function mapTopLuminance(value: number, topMin: number): number {
  const top = clampByte(topMin);
  const source = clampByte(value);
  return top + (source / 255) * (255 - top);
}

/** 将里图亮度线性映射到 [0, bottomMax]，绝不会被上下截断。 */
export function mapBottomLuminance(value: number, bottomMax: number): number {
  const bottom = clampByte(bottomMax);
  return (clampByte(value) / 255) * bottom;
}

/** 合成单个 RGBA 像素。 */
export function composeMiragePixel(
  top: RGB,
  bottom: RGB,
  options: MirageOptions = DEFAULT_MIRAGE_OPTIONS,
): RGBA {
  validateMirageOptions(options);

  const topLuminance = Math.round(mapTopLuminance(luminance(top), options.topMin));
  const bottomLuminance = Math.round(mapBottomLuminance(luminance(bottom), options.bottomMax));
  const alpha = clamp(Math.round(255 - topLuminance + bottomLuminance), 0, 255);
  const gray =
    alpha === 0
      ? 0
      : clamp(Math.round((bottomLuminance * 255) / alpha), 0, 255);

  return { r: gray, g: gray, b: gray, a: alpha };
}

/** 校验像素缓冲并返回格子数。 */
function validateBuffer(
  pixels: Uint8ClampedArray | readonly number[],
  width: number,
  height: number,
  label: string,
): number {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error('图片宽高必须为正整数');
  }
  if (pixels.length < width * height * 4) {
    throw new Error(`${label}像素数据长度不足`);
  }
  return width * height;
}

/**
 * 逐像素合成整张幻影坦克图。输入/输出均为 RGBA、行优先、每像素 4 字节。
 * 输出 alpha 0 的像素 gray 恒为 0，不会产生 NaN 或越界值。
 */
export function composeMirage(
  topPixels: Uint8ClampedArray | readonly number[],
  bottomPixels: Uint8ClampedArray | readonly number[],
  width: number,
  height: number,
  options: MirageOptions = DEFAULT_MIRAGE_OPTIONS,
): Uint8ClampedArray {
  validateMirageOptions(options);
  validateBuffer(topPixels, width, height, '表图');
  validateBuffer(bottomPixels, width, height, '里图');

  const total = width * height;
  const output = new Uint8ClampedArray(total * 4);

  for (let index = 0; index < total; index += 1) {
    const offset = index * 4;
    const result = composeMiragePixel(
      { r: topPixels[offset] ?? 0, g: topPixels[offset + 1] ?? 0, b: topPixels[offset + 2] ?? 0 },
      {
        r: bottomPixels[offset] ?? 0,
        g: bottomPixels[offset + 1] ?? 0,
        b: bottomPixels[offset + 2] ?? 0,
      },
      options,
    );
    output[offset] = result.r;
    output[offset + 1] = result.g;
    output[offset + 2] = result.b;
    output[offset + 3] = result.a;
  }

  return output;
}

/**
 * 把带 alpha 的合成像素放到纯白/纯黑背景上预览（alpha 混合），
 * 返回不透明的 RGBA 缓冲，方便直接 putImageData。
 */
export function compositeMirageOnBackground(
  pixels: Uint8ClampedArray | readonly number[],
  background: PreviewBackground,
): Uint8ClampedArray {
  const total = Math.floor(pixels.length / 4);
  const output = new Uint8ClampedArray(total * 4);
  const backdrop = background === 'white' ? 255 : 0;

  for (let index = 0; index < total; index += 1) {
    const offset = index * 4;
    const gray = clampByte(pixels[offset] ?? 0);
    const alpha = clampByte(pixels[offset + 3] ?? 0);
    const blended = Math.round((gray * alpha + backdrop * (255 - alpha)) / 255);
    output[offset] = blended;
    output[offset + 1] = blended;
    output[offset + 2] = blended;
    output[offset + 3] = 255;
  }

  return output;
}

/** 统计合成图的透明像素与 alpha 范围，供界面展示。 */
export function summarizeMirageAlpha(pixels: Uint8ClampedArray | readonly number[]): {
  transparent: number;
  minAlpha: number;
  maxAlpha: number;
} {
  const total = Math.floor(pixels.length / 4);
  let transparent = 0;
  let minAlpha = 255;
  let maxAlpha = 0;
  for (let index = 0; index < total; index += 1) {
    const alpha = clampByte(pixels[index * 4 + 3] ?? 0);
    if (alpha === 0) transparent += 1;
    if (alpha < minAlpha) minAlpha = alpha;
    if (alpha > maxAlpha) maxAlpha = alpha;
  }
  if (total === 0) return { transparent: 0, minAlpha: 0, maxAlpha: 0 };
  return { transparent, minAlpha, maxAlpha };
}
