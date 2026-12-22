import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MIRAGE_OPTIONS,
  composeMirage,
  composeMiragePixel,
  compositeMirageOnBackground,
  luminance,
  mapBottomLuminance,
  mapTopLuminance,
  summarizeMirageAlpha,
  validateMirageOptions,
  type MirageOptions,
  type RGB,
} from './mirage';

const OPTIONS: MirageOptions = DEFAULT_MIRAGE_OPTIONS;
const CHANNELS = [0, 64, 128, 192, 255] as const;

function gray(value: number): RGB {
  return { r: value, g: value, b: value };
}

function composite(pixel: { r: number; a: number }, background: 'white' | 'black'): number {
  const backdrop = background === 'white' ? 255 : 0;
  return (pixel.r * pixel.a + backdrop * (255 - pixel.a)) / 255;
}

describe('mirage 亮度区间映射', () => {
  it('默认区间与线性映射不截断', () => {
    expect(validateMirageOptions(OPTIONS)).toBeUndefined();
    expect(OPTIONS.topMin).toBeGreaterThanOrEqual(OPTIONS.bottomMax);
    expect(mapTopLuminance(0, 200)).toBe(200);
    expect(mapTopLuminance(255, 200)).toBe(255);
    expect(mapTopLuminance(128, 200)).toBeCloseTo(200 + (128 / 255) * 55, 6);
    expect(mapBottomLuminance(0, 100)).toBe(0);
    expect(mapBottomLuminance(255, 100)).toBe(100);
    expect(mapBottomLuminance(128, 100)).toBeCloseTo((128 / 255) * 100, 6);
    // 中间亮度也必须落在区间内，不做截断
    for (let value = 0; value <= 255; value += 1) {
      const top = mapTopLuminance(value, 200);
      const bottom = mapBottomLuminance(value, 100);
      expect(top).toBeGreaterThanOrEqual(200);
      expect(top).toBeLessThanOrEqual(255);
      expect(bottom).toBeGreaterThanOrEqual(0);
      expect(bottom).toBeLessThanOrEqual(100);
    }
  });

  it('区间参数不合法时拒绝合成', () => {
    expect(() => validateMirageOptions({ topMin: 90, bottomMax: 100 })).toThrow(/topMin/);
    expect(() => validateMirageOptions({ topMin: 300, bottomMax: 100 })).toThrow(/0–255/);
    expect(() => validateMirageOptions({ topMin: 200, bottomMax: -1 })).toThrow(/0–255/);
    expect(() => validateMirageOptions({ topMin: Number.NaN, bottomMax: 100 })).toThrow(/有效数字/);
    expect(() =>
      composeMiragePixel(gray(255), gray(0), { topMin: 0, bottomMax: 255 }),
    ).toThrow(/topMin/);
  });

  it('Rec.601 亮度对纯黑/纯白与彩色通道计算正确', () => {
    expect(luminance(gray(0))).toBe(0);
    expect(luminance(gray(255))).toBeCloseTo(255, 6);
    expect(luminance({ r: 255, g: 0, b: 0 })).toBeCloseTo(0.299 * 255, 6);
    expect(luminance({ r: 0, g: 255, b: 0 })).toBeCloseTo(0.587 * 255, 6);
    expect(luminance({ r: 0, g: 0, b: 255 })).toBeCloseTo(0.114 * 255, 6);
  });
});

describe('mirage 单像素合成数学不变量', () => {
  it('严格遵循 alpha 与 gray 公式，且 topMin >= bottomMax 时 L_top >= L_bottom', () => {
    for (const topValue of CHANNELS) {
      for (const bottomValue of CHANNELS) {
        const result = composeMiragePixel(gray(topValue), gray(bottomValue), OPTIONS);
        const top = Math.round(mapTopLuminance(topValue, OPTIONS.topMin));
        const bottom = Math.round(mapBottomLuminance(bottomValue, OPTIONS.bottomMax));

        expect(top).toBeGreaterThanOrEqual(bottom);
        const expectedAlpha = Math.min(255, Math.max(0, 255 - top + bottom));
        const expectedGray =
          expectedAlpha === 0 ? 0 : Math.min(255, Math.max(0, Math.round((bottom * 255) / expectedAlpha)));

        expect(result.a).toBe(expectedAlpha);
        expect(result.r).toBe(expectedGray);
        expect(result.g).toBe(expectedGray);
        expect(result.b).toBe(expectedGray);
        for (const channel of [result.r, result.g, result.b, result.a]) {
          expect(Number.isFinite(channel)).toBe(true);
          expect(channel).toBeGreaterThanOrEqual(0);
          expect(channel).toBeLessThanOrEqual(255);
        }
      }
    }
  });

  it('白底合成近似表图、黑底合成近似里图（全通道组合扫描）', () => {
    for (const topRed of CHANNELS) {
      for (const topGreen of CHANNELS) {
        for (const topBlue of CHANNELS) {
          const topColor = { r: topRed, g: topGreen, b: topBlue };
          for (const bottomValue of CHANNELS) {
            const result = composeMiragePixel(topColor, gray(bottomValue), OPTIONS);
            const expectedTop = Math.round(mapTopLuminance(luminance(topColor), OPTIONS.topMin));
            const expectedBottom = Math.round(mapBottomLuminance(bottomValue, OPTIONS.bottomMax));

            expect(Math.abs(composite(result, 'white') - expectedTop)).toBeLessThanOrEqual(1.5);
            expect(Math.abs(composite(result, 'black') - expectedBottom)).toBeLessThanOrEqual(1.5);
          }
        }
      }
    }
  });

  it('表图纯白 + 里图纯黑得到全透明像素，gray 固定为 0', () => {
    const result = composeMiragePixel(gray(255), gray(0), OPTIONS);
    expect(result).toEqual({ r: 0, g: 0, b: 0, a: 0 });
    expect(Number.isNaN(result.r)).toBe(false);
  });

  it('边界组合 topMin = bottomMax 仍保持公式与白/黑底不变量', () => {
    const options = { topMin: 128, bottomMax: 128 };
    const cases: [number, number][] = [
      [0, 0],
      [0, 255],
      [255, 0],
      [255, 255],
      [128, 128],
    ];
    for (const [topValue, bottomValue] of cases) {
      const result = composeMiragePixel(gray(topValue), gray(bottomValue), options);
      const top = Math.round(mapTopLuminance(topValue, 128));
      const bottom = Math.round(mapBottomLuminance(bottomValue, 128));
      expect(top).toBeGreaterThanOrEqual(bottom);
      expect(result.a).toBe(255 - top + bottom);
      expect(result.a).toBeGreaterThanOrEqual(0);
      expect(result.a).toBeLessThanOrEqual(255);
      if (result.a > 0) {
        expect(result.r).toBe(Math.round((bottom * 255) / result.a));
      }
      expect(Math.abs(composite(result, 'white') - top)).toBeLessThanOrEqual(1.5);
      expect(Math.abs(composite(result, 'black') - bottom)).toBeLessThanOrEqual(1.5);
    }
  });

  it('自定义区间同样满足不变量', () => {
    const custom = { topMin: 240, bottomMax: 40 };
    for (const topValue of [0, 128, 255]) {
      for (const bottomValue of [0, 128, 255]) {
        const result = composeMiragePixel(gray(topValue), gray(bottomValue), custom);
        const top = Math.round(mapTopLuminance(topValue, custom.topMin));
        const bottom = Math.round(mapBottomLuminance(bottomValue, custom.bottomMax));
        expect(top).toBeGreaterThanOrEqual(bottom);
        expect(result.a).toBe(255 - top + bottom);
        expect(Math.abs(composite(result, 'white') - top)).toBeLessThanOrEqual(1.5);
        expect(Math.abs(composite(result, 'black') - bottom)).toBeLessThanOrEqual(1.5);
      }
    }
  });
});

describe('mirage 整图合成与预览', () => {
  function makePixels(width: number, height: number, colorAt: (x: number, y: number) => RGB): Uint8ClampedArray {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const color = colorAt(x, y);
        const offset = (y * width + x) * 4;
        data[offset] = color.r;
        data[offset + 1] = color.g;
        data[offset + 2] = color.b;
        data[offset + 3] = 255;
      }
    }
    return data;
  }

  it('逐像素合成整图，输出长度与尺寸一致且无 NaN/越界', () => {
    const width = 3;
    const height = 2;
    const topPixels = makePixels(width, height, (x) => gray((x * 3) % 256));
    const bottomPixels = makePixels(width, height, (x, y) => gray((x * 5 + y * 7) % 256));
    const output = composeMirage(topPixels, bottomPixels, width, height, OPTIONS);

    expect(output).toBeInstanceOf(Uint8ClampedArray);
    expect(output).toHaveLength(width * height * 4);
    for (let index = 0; index < width * height; index += 1) {
      const offset = index * 4;
      const expected = composeMiragePixel(
        { r: topPixels[offset]!, g: topPixels[offset + 1]!, b: topPixels[offset + 2]! },
        { r: bottomPixels[offset]!, g: bottomPixels[offset + 1]!, b: bottomPixels[offset + 2]! },
        OPTIONS,
      );
      expect([output[offset], output[offset + 1], output[offset + 2], output[offset + 3]]).toEqual([
        expected.r,
        expected.g,
        expected.b,
        expected.a,
      ]);
    }
  });

  it('白底 / 黑底预览分别还原表图与里图的灰度', () => {
    const width = 2;
    const height = 1;
    const topPixels = makePixels(width, height, (x) => gray(x === 0 ? 255 : 0));
    const bottomPixels = makePixels(width, height, (x) => gray(x === 0 ? 0 : 255));
    const composed = composeMirage(topPixels, bottomPixels, width, height, OPTIONS);

    const whiteBackground = compositeMirageOnBackground(composed, 'white');
    const blackBackground = compositeMirageOnBackground(composed, 'black');

    expect(Array.from(whiteBackground)).toEqual([255, 255, 255, 255, 200, 200, 200, 255]);
    expect(Array.from(blackBackground)).toEqual([0, 0, 0, 255, 100, 100, 100, 255]);
  });

  it('alpha 统计与输入校验', () => {
    const topPixels = makePixels(2, 1, () => gray(255));
    const bottomPixels = makePixels(2, 1, () => gray(0));
    const composed = composeMirage(topPixels, bottomPixels, 2, 1, OPTIONS);
    expect(summarizeMirageAlpha(composed)).toEqual({ transparent: 2, minAlpha: 0, maxAlpha: 0 });

    expect(() => composeMirage(topPixels, bottomPixels, 2, 1, { topMin: 100, bottomMax: 200 })).toThrow(
      /topMin/,
    );
    expect(() => composeMirage(new Uint8ClampedArray(4), bottomPixels, 2, 1)).toThrow(/长度不足/);
    expect(() => composeMirage(topPixels, bottomPixels, 0, 1)).toThrow(/宽高/);
  });
});
