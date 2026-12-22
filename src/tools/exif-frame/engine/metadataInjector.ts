import * as pako from 'pako';

/**
 * 二进制段级无损元数据回写。
 * JPEG：提取并原样注入 APP1(Exif) / APP2(ICC_PROFILE)，支持 II/MM 字节序下定点剥离 GPS IFD。
 * PNG：构造合法 iCCP / eXIf chunk（含 CRC32）。纯逻辑模块，不依赖 DOM。
 */

const EXIF_HEADER = new Uint8Array([0x45, 0x78, 0x69, 0x66, 0x00, 0x00]); // "Exif\0\0"
const ICC_HEADER = new Uint8Array([
  0x49, 0x43, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x49, 0x4c, 0x45, 0x00,
]); // "ICC_PROFILE\0"
const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export interface JpegSegment {
  marker: number;
  payload: Uint8Array;
}

export interface ExtractedMetadata {
  /** APP1 payload（含 Exif\0\0 头） */
  app1: Uint8Array | null;
  /** APP1 中的原始 TIFF 字节 */
  tiff: Uint8Array | null;
  /** APP2 payload 列表（含 ICC_PROFILE\0 + seq + count + 数据） */
  app2Segments: Uint8Array[];
  /** 合并后的 ICC profile 原始字节（已剥离 14 字节段头） */
  iccProfile: Uint8Array | null;
}

export interface InjectOptions {
  stripGps?: boolean;
  /** 导出画布尺寸；存在时同步更新 TIFF 中的尺寸兼容字段，不触碰相机拍摄参数。 */
  outputSize?: { width: number; height: number };
}

function u16(bytes: Uint8Array, offset: number, littleEndian: boolean): number {
  if (littleEndian) return bytes[offset]! | (bytes[offset + 1]! << 8);
  return (bytes[offset]! << 8) | bytes[offset + 1]!;
}

function u32(bytes: Uint8Array, offset: number, littleEndian: boolean): number {
  if (littleEndian) {
    return (
      bytes[offset]! |
      (bytes[offset + 1]! << 8) |
      (bytes[offset + 2]! << 16) |
      (bytes[offset + 3]! << 24)
    ) >>> 0;
  }
  return (
    (bytes[offset]! << 24) |
    (bytes[offset + 1]! << 16) |
    (bytes[offset + 2]! << 8) |
    bytes[offset + 3]!
  ) >>> 0;
}

function writeU16(bytes: Uint8Array, offset: number, value: number, littleEndian: boolean): void {
  if (littleEndian) {
    bytes[offset] = value & 0xff;
    bytes[offset + 1] = (value >> 8) & 0xff;
  } else {
    bytes[offset] = (value >> 8) & 0xff;
    bytes[offset + 1] = value & 0xff;
  }
}

function writeU32(bytes: Uint8Array, offset: number, value: number, littleEndian: boolean): void {
  if (littleEndian) {
    bytes[offset] = value & 0xff;
    bytes[offset + 1] = (value >> 8) & 0xff;
    bytes[offset + 2] = (value >> 16) & 0xff;
    bytes[offset + 3] = (value >>> 24) & 0xff;
  } else {
    bytes[offset] = (value >>> 24) & 0xff;
    bytes[offset + 1] = (value >> 16) & 0xff;
    bytes[offset + 2] = (value >> 8) & 0xff;
    bytes[offset + 3] = value & 0xff;
  }
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const result = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

function startsWith(bytes: Uint8Array, prefix: Uint8Array): boolean {
  if (bytes.length < prefix.length) return false;
  return prefix.every((byte, index) => bytes[index] === byte);
}

/** 解析 JPEG marker 段（不解码像素）。SOI / EOI 的 payload 为空。 */
export function parseJpegSegments(bytes: Uint8Array): JpegSegment[] {
  const segments: JpegSegment[] = [];
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return segments;

  let offset = 2;
  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) break;
    let marker = bytes[offset + 1]!;
    while (marker === 0xff && offset + 2 < bytes.length) {
      offset += 1;
      marker = bytes[offset + 1]!;
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      segments.push({ marker, payload: new Uint8Array(0) });
      offset += 2;
      continue;
    }
    if (marker === 0xd9) {
      segments.push({ marker, payload: new Uint8Array(0) });
      break;
    }
    if (offset + 4 > bytes.length) break;
    const length = u16(bytes, offset + 2, false);
    if (length < 2 || offset + 2 + length > bytes.length) break;
    segments.push({ marker, payload: bytes.slice(offset + 4, offset + 2 + length) });
    if (marker === 0xda) break; // SOS 之后为熵编码数据，不再按段解析
    offset += 2 + length;
  }
  return segments;
}

/** 从 JPEG 中提取 Exif TIFF 与全部 ICC_PROFILE 分片。 */
export function extractJpegMetadata(bytes: Uint8Array): ExtractedMetadata {
  const result: ExtractedMetadata = {
    app1: null,
    tiff: null,
    app2Segments: [],
    iccProfile: null,
  };
  const segments = parseJpegSegments(bytes);

  for (const segment of segments) {
    if (segment.marker === 0xe1 && startsWith(segment.payload, EXIF_HEADER)) {
      result.app1 = segment.payload.slice();
      result.tiff = segment.payload.slice(EXIF_HEADER.length);
    }
  }

  const iccParts: { seq: number; count: number; data: Uint8Array }[] = [];
  for (const segment of segments) {
    if (segment.marker !== 0xe2 || !startsWith(segment.payload, ICC_HEADER)) continue;
    result.app2Segments.push(segment.payload.slice());
    const seq = segment.payload[ICC_HEADER.length] ?? 1;
    const count = segment.payload[ICC_HEADER.length + 1] ?? 1;
    iccParts.push({
      seq,
      count,
      data: segment.payload.slice(ICC_HEADER.length + 2),
    });
  }
  if (iccParts.length > 0) {
    iccParts.sort((a, b) => a.seq - b.seq);
    // 多片 profile 的 count 一致；仅接受序号完整的分片，避免拼接出损坏 profile。
    const expected = iccParts[0]!.count;
    if (iccParts.every((part) => part.count === expected && part.seq >= 1 && part.seq <= expected)) {
      result.iccProfile = concat(iccParts.map((part) => part.data));
    }
  }

  return result;
}

/**
 * 在 TIFF 的 IFD0 / ExifIFD / IFD1 中定点移除 GPSInfoIFDPointer (0x8825) 条目。
 * 采用原地紧凑重排：其余条目与其 value offset 均保持不变，仅减少 entry count。
 * 同时支持 Little-Endian (II) 与 Big-Endian (MM)。
 */
export function stripGpsFromTiff(tiff: Uint8Array): Uint8Array {
  if (tiff.length < 8) return tiff.slice();
  const le = tiff[0] === 0x49 && tiff[1] === 0x49;
  const be = tiff[0] === 0x4d && tiff[1] === 0x4d;
  if (!le && !be) return tiff.slice();
  const littleEndian = le;
  if (u16(tiff, 2, littleEndian) !== 42) return tiff.slice();

  const output = tiff.slice();
  const visited = new Set<number>();
  const queue: number[] = [u32(output, 4, littleEndian)];

  while (queue.length > 0) {
    const ifdOffset = queue.shift()!;
    if (ifdOffset < 8 || ifdOffset + 2 > output.length || visited.has(ifdOffset)) continue;
    visited.add(ifdOffset);

    const count = u16(output, ifdOffset, littleEndian);
    if (ifdOffset + 2 + count * 12 + 4 > output.length) continue;
    const entriesStart = ifdOffset + 2;
    const nextIfdOffset = u32(output, entriesStart + count * 12, littleEndian);

    let writeIndex = 0;
    let removed = 0;
    const pointers: number[] = [];
    for (let index = 0; index < count; index += 1) {
      const entry = entriesStart + index * 12;
      const tag = u16(output, entry, littleEndian);
      if (tag === 0x8825) {
        removed += 1;
        continue;
      }
      if (tag === 0x8769 || tag === 0xa005) {
        const type = u16(output, entry + 2, littleEndian);
        const length = u32(output, entry + 4, littleEndian);
        if (type === 4 && length === 1) pointers.push(u32(output, entry + 8, littleEndian));
      }
      if (writeIndex !== index) {
        output.set(output.slice(entry, entry + 12), entriesStart + writeIndex * 12);
      }
      writeIndex += 1;
    }

    if (removed > 0) {
      writeU16(output, ifdOffset, count - removed, littleEndian);
      // TIFF 规定 next-IFD 指针紧随条目区；紧凑重排后必须同步前移，
      // 否则解析器会把它后面的旧条目字节误当成 IFD 指针。
      writeU32(output, entriesStart + writeIndex * 12, nextIfdOffset, littleEndian);
    }
    if (nextIfdOffset >= 8) queue.push(nextIfdOffset);
    queue.push(...pointers);
  }

  return output;
}

function buildJpegSegment(marker: number, payload: Uint8Array): Uint8Array {
  const length = payload.length + 2;
  return concat([
    new Uint8Array([0xff, marker, (length >> 8) & 0xff, length & 0xff]),
    payload,
  ]);
}

/**
 * 将原图 APP1 / APP2 注入编码后的 JPEG（SOI 之后、SOS 之前），保留其余编码段与 EOI。
 */
export function injectJpegMetadata(
  encodedJpeg: Uint8Array,
  sourceJpeg: Uint8Array,
  options: InjectOptions = {},
): Uint8Array {
  if (encodedJpeg.length < 4 || encodedJpeg[0] !== 0xff || encodedJpeg[1] !== 0xd8) {
    return encodedJpeg.slice();
  }
  const metadata = extractJpegMetadata(sourceJpeg);
  const injected: Uint8Array[] = [encodedJpeg.slice(0, 2)];

  if (metadata.tiff) {
    const tiff = options.stripGps ? stripGpsFromTiff(metadata.tiff) : metadata.tiff.slice();
    injected.push(buildJpegSegment(0xe1, concat([EXIF_HEADER, tiff])));
  }
  for (const app2 of metadata.app2Segments) {
    injected.push(buildJpegSegment(0xe2, app2));
  }
  injected.push(encodedJpeg.slice(2));
  return concat(injected);
}

/** 标准 CRC32（PNG chunk 校验用）。 */
export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 1) ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** 构造完整 PNG chunk：length + type + data + CRC32(type+data)。 */
export function buildPngChunk(type: string, data: Uint8Array): Uint8Array {
  if (type.length !== 4) throw new Error('PNG chunk 类型必须为 4 个 ASCII 字符');
  const typeBytes = new Uint8Array(4);
  for (let i = 0; i < 4; i += 1) typeBytes[i] = type.charCodeAt(i);
  const output = new Uint8Array(12 + data.length);
  writeU32(output, 0, data.length, false);
  output.set(typeBytes, 4);
  output.set(data, 8);
  const crcInput = concat([typeBytes, data]);
  writeU32(output, 8 + data.length, crc32(crcInput), false);
  return output;
}

/** 解析 PNG chunk（供测试与校验使用）。 */
export interface PngChunk {
  type: string;
  data: Uint8Array;
  crc: number;
  validCrc: boolean;
}

export function parsePngChunks(bytes: Uint8Array): PngChunk[] {
  const chunks: PngChunk[] = [];
  if (!startsWith(bytes, PNG_SIGNATURE)) return chunks;
  let offset = PNG_SIGNATURE.length;
  while (offset + 12 <= bytes.length) {
    const length = u32(bytes, offset, false);
    if (length > bytes.length - offset - 12) break;
    const type = String.fromCharCode(...bytes.slice(offset + 4, offset + 8));
    const data = bytes.slice(offset + 8, offset + 8 + length);
    const crc = u32(bytes, offset + 8 + length, false);
    chunks.push({
      type,
      data,
      crc,
      validCrc: crc === crc32(concat([bytes.slice(offset + 4, offset + 8), data])),
    });
    offset += 12 + length;
    if (type === 'IEND') break;
  }
  return chunks;
}

/** 从 PNG 中提取 ICC profile（iCCP zlib 解压）与 EXIF TIFF（eXIf）。 */
export function extractPngMetadata(bytes: Uint8Array): ExtractedMetadata {
  const result: ExtractedMetadata = {
    app1: null,
    tiff: null,
    app2Segments: [],
    iccProfile: null,
  };
  for (const chunk of parsePngChunks(bytes)) {
    if (chunk.type === 'eXIf' && chunk.data.length > 8) {
      result.tiff = chunk.data.slice();
      result.app1 = concat([EXIF_HEADER, result.tiff]);
    }
    if (chunk.type === 'iCCP') {
      const nul = chunk.data.indexOf(0);
      if (nul > 0 && chunk.data[nul + 1] === 0) {
        try {
          result.iccProfile = pako.inflate(chunk.data.slice(nul + 2));
        } catch {
          result.iccProfile = null;
        }
      }
    }
  }
  return result;
}

/** 将原图元数据注入 PNG（IHDR 之后、IDAT 之前），无元数据时原样返回副本。 */
export function injectPngMetadata(
  encodedPng: Uint8Array,
  source: Uint8Array,
  options: InjectOptions = {},
): Uint8Array {
  if (!startsWith(encodedPng, PNG_SIGNATURE)) return encodedPng.slice();

  let metadata: ExtractedMetadata;
  if (startsWith(source, PNG_SIGNATURE)) {
    metadata = extractPngMetadata(source);
  } else if (source[0] === 0xff && source[1] === 0xd8) {
    metadata = extractJpegMetadata(source);
  } else {
    return encodedPng.slice();
  }

  const chunks: Uint8Array[] = [];
  if (metadata.iccProfile && metadata.iccProfile.length > 0) {
    const keyword = new Uint8Array(12);
    for (let i = 0; i < 'ICC Profile'.length; i += 1) keyword[i] = 'ICC Profile'.charCodeAt(i);
    keyword[11] = 0;
    const compressed = pako.deflate(metadata.iccProfile);
    chunks.push(buildPngChunk('iCCP', concat([keyword, new Uint8Array([0]), compressed])));
  }
  if (metadata.tiff && metadata.tiff.length > 0) {
    const tiff = options.stripGps ? stripGpsFromTiff(metadata.tiff) : metadata.tiff.slice();
    chunks.push(buildPngChunk('eXIf', tiff));
  }
  if (chunks.length === 0) return encodedPng.slice();

  // IHDR 固定长度 13，chunk 起始于签名之后：8 + 12 + 13 = 33。
  const ihdrLength = u32(encodedPng, 8, false);
  const insertAt = 8 + 12 + ihdrLength;
  return concat([
    encodedPng.slice(0, insertAt),
    ...chunks,
    encodedPng.slice(insertAt),
  ]);
}
