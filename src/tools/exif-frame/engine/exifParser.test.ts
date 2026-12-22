import { describe, expect, it } from 'vitest';
import {
  composeCameraTitle,
  detectP3,
  normalizeMake,
  snapshotHasGps,
  formatAperture,
  formatDateTime,
  formatFocalLength,
  formatIso,
  formatShutter,
} from './exifParser';

describe('EXIF 格式化与规范化', () => {
  it('快门 <1s 输出精准倒数分数，>=1s 输出秒数', () => {
    expect(formatShutter(1 / 125)).toBe('1/125s');
    expect(formatShutter(1 / 4000)).toBe('1/4000s');
    expect(formatShutter(0.5)).toBe('1/2s');
    expect(formatShutter(2)).toBe('2s');
    expect(formatShutter(1.5)).toBe('1.5s');
    expect(formatShutter(0)).toBe('');
  });

  it('光圈去除多余尾零，焦距支持等效切换', () => {
    expect(formatAperture(11)).toBe('f/11');
    expect(formatAperture(1.8)).toBe('f/1.8');
    expect(formatAperture(1)).toBe('f/1');
    expect(formatFocalLength(300)).toBe('300mm');
    expect(formatFocalLength(35.5)).toBe('35.5mm');
    expect(formatFocalLength(50, true, 75)).toBe('75mm');
    expect(formatFocalLength(50, true, 0)).toBe('50mm');
  });

  it('ISO 与日期格式化', () => {
    expect(formatIso(100)).toBe('ISO100');
    expect(formatIso(0)).toBe('');
    expect(formatDateTime('2026:12:22 20:15:00')).toBe('2026.12.22 20:15');
  });

  it('品牌规范化与机型去重', () => {
    expect(normalizeMake('NIKON CORPORATION')).toBe('NIKON');
    expect(composeCameraTitle('NIKON CORPORATION', 'NIKON D7000')).toBe('NIKON D7000');
    expect(composeCameraTitle('NIKON CORPORATION', 'D7000')).toBe('NIKON D7000');
    expect(composeCameraTitle('', 'D7000')).toBe('D7000');
  });

  it('检测 Display P3 与 GPS 状态', () => {
    const p3 = new TextEncoder().encode('icc: display P3 profile');
    expect(detectP3(p3)).toBe(true);
    expect(detectP3(new Uint8Array([1, 2, 3]))).toBe(false);
    expect(snapshotHasGps({ GPSLatitude: [40, 30, 0] })).toBe(true);
    expect(snapshotHasGps({ Make: 'NIKON' })).toBe(false);
  });
});
