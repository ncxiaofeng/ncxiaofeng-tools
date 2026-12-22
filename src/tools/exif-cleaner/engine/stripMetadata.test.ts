import * as exifr from 'exifr';
import { describe, expect, it } from 'vitest';
import { buildPngChunk, crc32 } from '../../exif-frame/engine/metadataInjector';
import { detectImageFormat, stripJpegMetadata, stripMetadata, stripPngMetadata } from './stripMetadata';

const EXIF_HEADER = new TextEncoder().encode('Exif\0\0');

function concat(parts: Uint8Array[]): Uint8Array {
  const output = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function u16(value: number, le: boolean): Uint8Array {
  return le
    ? new Uint8Array([value & 0xff, (value >> 8) & 0xff])
    : new Uint8Array([(value >> 8) & 0xff, value & 0xff]);
}

function u32(value: number, le: boolean): Uint8Array {
  return le
    ? new Uint8Array([value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >>> 24) & 0xff])
    : new Uint8Array([(value >>> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]);
}

function inline(bytes: number[]): Uint8Array {
  const result = new Uint8Array(4);
  result.set(bytes.slice(0, 4));
  return result;
}

/** 合成含相机 Make/Model 与 GPS 坐标的合法 TIFF（支持 II / MM）。 */
function buildTiff(le: boolean): Uint8Array {
  const buffer = new Uint8Array(512);
  let cursor = 8;
  const writeString = (text: string): number => {
    const bytes = new TextEncoder().encode(`${text}\0`);
    const offset = cursor;
    buffer.set(bytes, offset);
    cursor += bytes.length;
    return offset;
  };
  const writeRationals = (pairs: [number, number][]): number => {
    const offset = cursor;
    for (const [num, den] of pairs) {
      buffer.set(u32(num, le), cursor);
      buffer.set(u32(den, le), cursor + 4);
      cursor += 8;
    }
    return offset;
  };
  const writeIfd = (entries: [number, number, number, Uint8Array][], next = 0): number => {
    const offset = cursor;
    buffer.set(u16(entries.length, le), offset);
    cursor += 2;
    for (const [tag, type, count, value] of entries) {
      buffer.set(u16(tag, le), cursor);
      buffer.set(u16(type, le), cursor + 2);
      buffer.set(u32(count, le), cursor + 4);
      buffer.set(value, cursor + 8);
      cursor += 12;
    }
    buffer.set(u32(next, le), cursor);
    cursor += 4;
    return offset;
  };

  const makeOffset = writeString('NIKON CORPORATION');
  const modelOffset = writeString('NIKON D7000');
  const latOffset = writeRationals([[39, 1], [54, 1], [0, 1]]);
  const lonOffset = writeRationals([[116, 1], [23, 1], [0, 1]]);

  const gpsIfd = writeIfd([
    [0x0000, 1, 4, inline([2, 3, 0, 0])],
    [0x0001, 2, 2, inline([78, 0, 0, 0])],
    [0x0002, 5, 3, u32(latOffset, le)],
    [0x0003, 2, 2, inline([69, 0, 0, 0])],
    [0x0004, 5, 3, u32(lonOffset, le)],
  ]);
  const ifd0 = writeIfd([
    [0x010f, 2, 18, u32(makeOffset, le)],
    [0x0110, 2, 12, u32(modelOffset, le)],
    [0x8825, 4, 1, u32(gpsIfd, le)],
  ]);
  buffer.set(le ? [0x49, 0x49] : [0x4d, 0x4d]);
  buffer.set(u16(42, le), 2);
  buffer.set(u32(ifd0, le), 4);
  return buffer.slice(0, cursor);
}

function jpegSegment(marker: number, payload: Uint8Array): Uint8Array {
  const length = payload.length + 2;
  return concat([new Uint8Array([0xff, marker, (length >> 8) & 0xff, length & 0xff]), payload]);
}

const SCAN_DATA = new Uint8Array([
  0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
  0x12, 0x34, 0xff, 0x00, 0x56, 0x78, 0x9a, 0xbc, 0xff, 0xd9,
]);

function buildJpeg(le: boolean): Uint8Array {
  const app1 = concat([EXIF_HEADER, buildTiff(le)]);
  return concat([
    new Uint8Array([0xff, 0xd8]),
    jpegSegment(0xe0, new TextEncoder().encode('JFIF\0')), // APP0 必须保留
    jpegSegment(0xe1, app1),
    jpegSegment(0xfe, new TextEncoder().encode('Camera comment')), // COM 必须移除
    jpegSegment(0xed, new Uint8Array([1, 2, 3])), // APP13 (Photoshop/IPTC) 必须移除
    jpegSegment(0xdb, new Uint8Array([0x00, ...Array.from({ length: 64 }, () => 16)])), // DQT
    jpegSegment(0xc0, new Uint8Array([0x08, 0x00, 0x01, 0x00, 0x01, 0x01, 0x01, 0x11, 0x00])), // SOF0
    SCAN_DATA,
  ]);
}

function buildPng(): Uint8Array {
  return concat([
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    buildPngChunk('IHDR', new Uint8Array(13)),
    buildPngChunk('tEXt', new TextEncoder().encode('Author\0Cliff')),
    buildPngChunk('eXIf', buildTiff(true)),
    buildPngChunk('iTXt', new TextEncoder().encode('Note\0\0\0\0\0secret')),
    buildPngChunk('tIME', new Uint8Array(7)),
    buildPngChunk('iCCP', new Uint8Array([1, 2, 3])),
    buildPngChunk('IDAT', new Uint8Array([0x78, 0x9c, 0x03, 0x00])),
    buildPngChunk('IEND', new Uint8Array(0)),
  ]);
}

describe('exif-cleaner 纯二进制零重编码剥离引擎', () => {
  it.each([
    ['Little-Endian (II)', true],
    ['Big-Endian (MM)', false],
  ])('JPEG %s：APP1/GPS/COM 全剥离后 exifr 无 EXIF/GPS，扫描数据逐字节一致', async (_label, le) => {
    const source = buildJpeg(le);
    const before = (await exifr.parse(source)) as Record<string, unknown>;
    expect(before['Make']).toBe('NIKON CORPORATION');
    expect(before['GPSLatitude']).toBeDefined();

    const result = stripJpegMetadata(source);
    expect(result.valid).toBe(true);
    expect(result.removedTypes).toContain('APP1');
    expect(result.removedTypes).toContain('COM');
    expect(result.removedTypes).toContain('APP13');
    expect(result.removedBytes).toBeGreaterThan(0);
    expect(result.bytes.length).toBeLessThan(source.length);

    // FF D8..FF D9 完整
    expect(result.bytes[0]).toBe(0xff);
    expect(result.bytes[1]).toBe(0xd8);
    expect(result.bytes[result.bytes.length - 2]).toBe(0xff);
    expect(result.bytes[result.bytes.length - 1]).toBe(0xd9);

    // APP0 / DQT / SOF 保留，APP1-APP15 / COM 消失
    const decoded = new TextDecoder().decode(result.bytes);
    expect(decoded).toContain('JFIF');
    expect(decoded).not.toContain('NIKON CORPORATION');
    expect(decoded).not.toContain('Camera comment');

    // SOS + 完整熵编码数据逐字节与输入一致
    const sosIndex = source.indexOf(0xda, 2);
    expect(result.bytes.slice(result.bytes.length - SCAN_DATA.length)).toEqual(SCAN_DATA);
    expect(sosIndex).toBeGreaterThan(0);

    const after = await exifr.parse(result.bytes);
    expect(after).toBeUndefined();
    expect(detectImageFormat(result.bytes)).toBe('jpeg');
  });

  it('PNG：移除 eXIf/tEXt/iTXt/tIME，IHDR/IDAT/IEND 与色彩 chunk 完好', () => {
    const source = buildPng();
    const result = stripPngMetadata(source);
    expect(result.valid).toBe(true);
    expect(result.removedTypes).toEqual(['tEXt', 'eXIf', 'iTXt', 'tIME']);
    expect(result.removedBytes).toBeGreaterThan(0);

    const text = new TextDecoder().decode(result.bytes);
    expect(text).toContain('IHDR');
    expect(text).toContain('iCCP');
    expect(text).toContain('IDAT');
    expect(text).toContain('IEND');
    expect(text).not.toContain('Author');
    expect(text).not.toContain('NIKON CORPORATION');
    expect(text).not.toContain('secret');

    // 校验保留 chunk 的 CRC 均合法
    let offset = 8;
    let chunkCount = 0;
    while (offset + 12 <= result.bytes.length) {
      const length = ((result.bytes[offset]! << 24) | (result.bytes[offset + 1]! << 16) |
        (result.bytes[offset + 2]! << 8) | result.bytes[offset + 3]!) >>> 0;
      const type = String.fromCharCode(...result.bytes.slice(offset + 4, offset + 8));
      const crc = ((result.bytes[offset + 8 + length]! << 24) |
        (result.bytes[offset + 9 + length]! << 16) |
        (result.bytes[offset + 10 + length]! << 8) |
        result.bytes[offset + 11 + length]!) >>> 0;
      expect(crc).toBe(crc32(result.bytes.slice(offset + 4, offset + 8 + length)));
      expect(['IHDR', 'iCCP', 'IDAT', 'IEND']).toContain(type);
      offset += 12 + length;
      chunkCount += 1;
      if (type === 'IEND') break;
    }
    expect(chunkCount).toBe(4);
    expect(offset).toBe(result.bytes.length);
  });

  it('stripMetadata 自动识别格式并优雅拒绝未知数据', () => {
    expect(stripMetadata(buildJpeg(true)).valid).toBe(true);
    expect(stripMetadata(buildPng()).valid).toBe(true);
    const unknown = stripMetadata(new Uint8Array([1, 2, 3, 4]));
    expect(unknown.valid).toBe(false);
    expect(unknown.bytes).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(detectImageFormat(unknown.bytes)).toBe('unknown');
  });
});
