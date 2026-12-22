import { describe, expect, it } from 'vitest';
import { buildCompressJpegOptions, computeScaledSize, savingsPercent } from './compress';

describe('image-compress 纯计算逻辑', () => {
  it('等比缩放遵守最大宽/高限制且不放大', () => {
    expect(computeScaledSize(4000, 3000, 2000, 0)).toEqual({ width: 2000, height: 1500 });
    expect(computeScaledSize(4000, 3000, 0, 900)).toEqual({ width: 1200, height: 900 });
    expect(computeScaledSize(4000, 3000, 3000, 3000)).toEqual({ width: 3000, height: 2250 });
    expect(computeScaledSize(400, 300, 2000, 2000)).toEqual({ width: 400, height: 300 });
    expect(computeScaledSize(1001, 777, 500, 500)).toEqual({ width: 500, height: 388 });
  });

  it('节省百分比计算准确', () => {
    expect(savingsPercent(1000, 400)).toBe(60);
    expect(savingsPercent(1000, 1200)).toBe(-20);
    expect(savingsPercent(0, 100)).toBe(0);
  });

  it('MozJPEG 编码参数覆盖 10–100 画质并夹取边界', () => {
    expect(buildCompressJpegOptions(5).quality).toBe(10);
    expect(buildCompressJpegOptions(120).quality).toBe(100);
    expect(buildCompressJpegOptions(95).chroma_subsample).toBe(0);
    expect(buildCompressJpegOptions(60).chroma_subsample).toBe(2);
    expect(buildCompressJpegOptions(75).progressive).toBe(true);
  });
});
