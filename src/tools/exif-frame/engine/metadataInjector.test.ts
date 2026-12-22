import * as exifr from 'exifr';
import { describe, expect, it } from 'vitest';
import {
  buildPngChunk,
  crc32,
  injectJpegMetadata,
  injectPngMetadata,
  parseJpegSegments,
  parsePngChunks,
  stripGpsFromTiff,
} from './metadataInjector';

/** 测试夹具：合成带 II/MM EXIF（相机参数 + GPS）+ ICC 的合法 JPEG。 */

const EXIF_HEADER = new TextEncoder().encode('Exif\0\0');
const ICC_HEADER = new TextEncoder().encode('ICC_PROFILE\0');
const ICC_PROFILE = new TextEncoder().encode('synthetic-display-p3-icc-profile-payload');

function concat(parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function encodeU16(value: number, le: boolean): Uint8Array {
  return le
    ? new Uint8Array([value & 0xff, (value >> 8) & 0xff])
    : new Uint8Array([(value >> 8) & 0xff, value & 0xff]);
}

function encodeU32(value: number, le: boolean): Uint8Array {
  return le
    ? new Uint8Array([value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >>> 24) & 0xff])
    : new Uint8Array([(value >>> 24) & 0xff, (value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff]);
}

function inline(bytes: number[]): Uint8Array {
  const result = new Uint8Array(4);
  result.set(bytes.slice(0, 4));
  return result;
}

interface Entry {
  tag: number;
  type: number;
  count: number;
  value: Uint8Array;
}

class TiffWriter {
  private data = new Uint8Array(1024);
  private cursor = 8;

  constructor(private readonly le: boolean) {}

  private ensure(length: number): void {
    if (this.cursor + length <= this.data.length) return;
    const grown = new Uint8Array(this.data.length * 2);
    grown.set(this.data);
    this.data = grown;
  }

  private align(): void {
    if (this.cursor % 2 !== 0) this.cursor += 1;
  }

  private writeU16(offset: number, value: number): void {
    this.data.set(encodeU16(value, this.le), offset);
  }

  private writeU32(offset: number, value: number): void {
    this.data.set(encodeU32(value, this.le), offset);
  }

  writeString(text: string): number {
    this.align();
    const bytes = new TextEncoder().encode(`${text}\0`);
    this.ensure(bytes.length);
    const offset = this.cursor;
    this.data.set(bytes, offset);
    this.cursor += bytes.length;
    return offset;
  }

  writeRationals(pairs: [number, number][]): number {
    this.align();
    this.ensure(pairs.length * 8);
    const offset = this.cursor;
    for (const [numerator, denominator] of pairs) {
      this.writeU32(this.cursor, numerator);
      this.writeU32(this.cursor + 4, denominator);
      this.cursor += 8;
    }
    return offset;
  }

  writeIfd(entries: Entry[], next = 0): number {
    this.align();
    this.ensure(2 + entries.length * 12 + 4);
    const offset = this.cursor;
    this.writeU16(offset, entries.length);
    this.cursor += 2;
    for (const entry of entries) {
      this.writeU16(this.cursor, entry.tag);
      this.writeU16(this.cursor + 2, entry.type);
      this.writeU32(this.cursor + 4, entry.count);
      this.data.set(entry.value, this.cursor + 8);
      this.cursor += 12;
    }
    this.writeU32(this.cursor, next);
    this.cursor += 4;
    return offset;
  }

  finish(ifd0Offset: number): Uint8Array {
    this.data.set(this.le ? [0x49, 0x49] : [0x4d, 0x4d]);
    this.writeU16(2, 42);
    this.writeU32(4, ifd0Offset);
    return this.data.slice(0, this.cursor);
  }
}

function buildTiff(le: boolean): Uint8Array {
  const writer = new TiffWriter(le);
  const u32 = (value: number) => encodeU32(value, le);

  const makeOffset = writer.writeString('NIKON CORPORATION');
  const modelOffset = writer.writeString('NIKON D7000');
  const dateOffset = writer.writeString('2026:12:22 20:15:00');
  const exposureOffset = writer.writeRationals([[1, 125]]);
  const apertureOffset = writer.writeRationals([[11, 1]]);
  const focalOffset = writer.writeRationals([[300, 1]]);
  const gpsLatOffset = writer.writeRationals([[40, 1], [30, 1], [0, 1]]);
  const gpsLonOffset = writer.writeRationals([[116, 1], [0, 1], [0, 1]]);

  const gpsIfd = writer.writeIfd([
    { tag: 0x0000, type: 1, count: 4, value: inline([2, 3, 0, 0]) },
    { tag: 0x0001, type: 2, count: 2, value: inline([78, 0, 0, 0]) },
    { tag: 0x0002, type: 5, count: 3, value: u32(gpsLatOffset) },
    { tag: 0x0003, type: 2, count: 2, value: inline([69, 0, 0, 0]) },
    { tag: 0x0004, type: 5, count: 3, value: u32(gpsLonOffset) },
  ]);

  const exifIfd = writer.writeIfd([
    { tag: 0x829a, type: 5, count: 1, value: u32(exposureOffset) },
    { tag: 0x829d, type: 5, count: 1, value: u32(apertureOffset) },
    { tag: 0x920a, type: 5, count: 1, value: u32(focalOffset) },
    { tag: 0x8827, type: 3, count: 1, value: le ? inline([100, 0, 0, 0]) : inline([0, 100, 0, 0]) },
    { tag: 0x9003, type: 2, count: 20, value: u32(dateOffset) },
  ]);

  const ifd0 = writer.writeIfd([
    { tag: 0x010f, type: 2, count: 18, value: u32(makeOffset) },
    { tag: 0x0110, type: 2, count: 12, value: u32(modelOffset) },
    { tag: 0x8769, type: 4, count: 1, value: u32(exifIfd) },
    { tag: 0x8825, type: 4, count: 1, value: u32(gpsIfd) },
  ]);
  return writer.finish(ifd0);
}

function jpegSegment(marker: number, payload: Uint8Array): Uint8Array {
  const length = payload.length + 2;
  return concat([
    new Uint8Array([0xff, marker, (length >> 8) & 0xff, length & 0xff]),
    payload,
  ]);
}

function buildJpeg(le: boolean): Uint8Array {
  const app1 = concat([EXIF_HEADER, buildTiff(le)]);
  const app2 = concat([ICC_HEADER, new Uint8Array([1, 1]), ICC_PROFILE]);
  return concat([
    new Uint8Array([0xff, 0xd8]),
    jpegSegment(0xe1, app1),
    jpegSegment(0xe2, app2),
    new Uint8Array([0xff, 0xd9]),
  ]);
}

/** 模拟编码器产出的纯 JPEG 字节流（仅 SOI + SOS + EOI，无元数据）。 */
function encodedJpeg(): Uint8Array {
  return new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0xff, 0xd9]);
}

function buildPng(): Uint8Array {
  return concat([
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    buildPngChunk('IHDR', new Uint8Array(13)),
    buildPngChunk('IDAT', new Uint8Array([1, 2, 3, 4])),
    buildPngChunk('IEND', new Uint8Array(0)),
  ]);
}

async function parsedTags(bytes: Uint8Array): Promise<Record<string, unknown>> {
  return (await exifr.parse(bytes)) as Record<string, unknown> ?? {};
}

describe('JPEG 二进制段回写与 GPS 定点剥离', () => {
  it.each([
    ['Little-Endian (II)', true],
    ['Big-Endian (MM)', false],
  ])('%s：保留 GPS 时相机参数与定位均可读', async (_label, le) => {
    const source = buildJpeg(le);
    const output = injectJpegMetadata(encodedJpeg(), source, { stripGps: false });

    expect(output[0]).toBe(0xff);
    expect(output[1]).toBe(0xd8);
    expect(output[output.length - 2]).toBe(0xff);
    expect(output[output.length - 1]).toBe(0xd9);
    expect(parseJpegSegments(output).some((segment) => segment.marker === 0xe2)).toBe(true);

    const tags = await parsedTags(output);
    expect(tags['Make']).toBe('NIKON CORPORATION');
    expect(tags['Model']).toBe('NIKON D7000');
    expect(tags['FocalLength']).toBe(300);
    expect(tags['FNumber']).toBe(11);
    expect(tags['ExposureTime']).toBeCloseTo(1 / 125, 6);
    expect(tags['ISO']).toBe(100);
    expect(tags['GPSLatitude']).toBeDefined();
  });

  it.each([
    ['Little-Endian (II)', true],
    ['Big-Endian (MM)', false],
  ])('%s：剥离 GPS 后仅 GPS 消失，相机参数与 ICC 完整保留', async (_label, le) => {
    const source = buildJpeg(le);
    const output = injectJpegMetadata(encodedJpeg(), source, { stripGps: true });

    const tags = await parsedTags(output);
    expect(tags['Make']).toBe('NIKON CORPORATION');
    expect(tags['Model']).toBe('NIKON D7000');
    expect(tags['FocalLength']).toBe(300);
    expect(tags['FNumber']).toBe(11);
    expect(tags['ExposureTime']).toBeCloseTo(1 / 125, 6);
    expect(tags['ISO']).toBe(100);

    expect(tags['GPSLatitude']).toBeUndefined();
    expect(tags['GPSLongitude']).toBeUndefined();
    expect(tags['latitude']).toBeUndefined();
    expect(tags['longitude']).toBeUndefined();
    expect(tags['gps']).toBeUndefined();

    const segments = parseJpegSegments(output);
    const icc = segments.find((segment) => segment.marker === 0xe2);
    expect(icc).toBeDefined();
    expect(new TextDecoder().decode(icc!.payload)).toContain('ICC_PROFILE');
  });

  it('直接对 TIFF 剥离子项后仍保持合法 TIFF 头', () => {
    for (const le of [true, false]) {
      const tiff = buildTiff(le);
      const stripped = stripGpsFromTiff(tiff);
      expect(stripped[0]).toBe(tiff[0]);
      expect(stripped[1]).toBe(tiff[1]);
      expect(stripped.length).toBe(tiff.length);
    }
  });
});

describe('PNG iCCP / eXIf chunk 注入', () => {
  it('构造的 chunk 具备正确 CRC32', () => {
    const chunk = buildPngChunk('eXIf', new Uint8Array([1, 2, 3]));
    expect(chunk[0]).toBe(0);
    expect(chunk[3]).toBe(3);
    expect(new TextDecoder().decode(chunk.slice(4, 8))).toBe('eXIf');
    const body = concat([chunk.slice(4, 8), chunk.slice(8, 11)]);
    const crc = (chunk[11]! << 24) | (chunk[12]! << 16) | (chunk[13]! << 8) | chunk[14]!;
    expect(crc >>> 0).toBe(crc32(body));
  });

  it('注入后 chunk 顺序合法、CRC 有效，且 EXIF 剥离 GPS', async () => {
    const output = injectPngMetadata(buildPng(), buildJpeg(true), { stripGps: true });
    const chunks = parsePngChunks(output);
    expect(chunks.map((chunk) => chunk.type)).toEqual(['IHDR', 'iCCP', 'eXIf', 'IDAT', 'IEND']);
    expect(chunks.every((chunk) => chunk.validCrc)).toBe(true);

    const exifChunk = chunks.find((chunk) => chunk.type === 'eXIf')!;
    const exifBytes = exifChunk.data;
    const tags = await parsedTags(exifBytes);
    expect(tags['Make']).toBe('NIKON CORPORATION');
    expect(tags['GPSLatitude']).toBeUndefined();
  });

  it('无元数据的源图优雅透传', () => {
    const png = buildPng();
    const output = injectPngMetadata(png, new Uint8Array([1, 2, 3]));
    expect(output).toEqual(png);
  });
});
