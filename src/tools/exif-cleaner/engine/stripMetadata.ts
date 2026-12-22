/**
 * 纯二进制、零重编码元数据抹除引擎（无 DOM 依赖，可脱离浏览器单测）。
 *
 * JPEG：逐段解析 marker，移除 APP1–APP15 与 COM(0xFE)，完整保留 SOI / APP0(JFIF) /
 * DQT / DHT / SOF / DRI / SOS、SOS 之后的熵编码数据与 EOI —— 像素数据逐字节一致。
 * PNG：逐 chunk 解析，移除 eXIf / tEXt / zTXt / iTXt / tIME，完整保留 IHDR / PLTE /
 * tRNS / IDAT / IEND 及 iCCP / sRGB / gAMA / cHRM 等色彩 chunk。
 */

const JPEG_SOI = 0xd8;
const JPEG_EOI = 0xd9;
const JPEG_SOS = 0xda;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

const PNG_METADATA_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

export interface StripResult {
  /** 剥离后的完整二进制字节流 */
  bytes: Uint8Array;
  /** 被移除的段/chunk 类型（JPEG 形如 APP1 / COM，PNG 形如 eXIf / tEXt） */
  removedTypes: string[];
  /** 移除的字节数 */
  removedBytes: number;
  /** 输入是否为合法 JPEG / PNG 并被成功处理 */
  valid: boolean;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

function startsWith(bytes: Uint8Array, prefix: readonly number[]): boolean {
  if (bytes.length < prefix.length) return false;
  return prefix.every((byte, index) => bytes[index] === byte);
}

function readU16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! << 8) | bytes[offset + 1]!;
}

function readU32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset]! << 24) |
      (bytes[offset + 1]! << 16) |
      (bytes[offset + 2]! << 8) |
      bytes[offset + 3]!) >>> 0
  );
}

function isRemovableJpegMarker(marker: number): boolean {
  // APP1–APP15 (0xE1..0xEF) 与 COM (0xFE)
  return (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
}

function markerName(marker: number): string {
  if (marker === 0xfe) return 'COM';
  if (marker >= 0xe0 && marker <= 0xef) return `APP${marker - 0xe0}`;
  return `0x${marker.toString(16).toUpperCase().padStart(2, '0')}`;
}

/** 检测文件类型（JPEG / PNG / 其他）。 */
export function detectImageFormat(bytes: Uint8Array): 'jpeg' | 'png' | 'unknown' {
  if (startsWith(bytes, PNG_SIGNATURE)) return 'png';
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === JPEG_SOI) return 'jpeg';
  return 'unknown';
}

/**
 * 无损剥离 JPEG 元数据段；SOS 之后的熵编码数据逐字节原样保留。
 */
export function stripJpegMetadata(bytes: Uint8Array): StripResult {
  const invalid: StripResult = { bytes: bytes.slice(), removedTypes: [], removedBytes: 0, valid: false };
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== JPEG_SOI) return invalid;

  const kept: Uint8Array[] = [bytes.slice(0, 2)];
  const removedTypes: string[] = [];
  let removedBytes = 0;
  let offset = 2;
  let ended = false;

  while (offset < bytes.length) {
    // 允许 0xFF 填充字节，并保留原始字节序
    if (bytes[offset] !== 0xff) {
      // 非 marker 字节（异常流）安全透传，避免破坏数据
      kept.push(bytes.slice(offset));
      break;
    }
    const fillStart = offset;
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
    if (offset >= bytes.length) {
      kept.push(bytes.slice(fillStart));
      break;
    }
    const marker = bytes[offset]!;
    const prefix = bytes.slice(fillStart, offset);

    // 独立标记（无长度字段）：TEM / RST0–RST7 / SOI
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7) || marker === JPEG_SOI) {
      kept.push(prefix, bytes.slice(offset, offset + 1));
      offset += 1;
      continue;
    }

    if (marker === JPEG_EOI) {
      kept.push(prefix, bytes.slice(offset, offset + 1));
      ended = true;
      break;
    }

    if (offset + 3 >= bytes.length) break;
    const length = readU16(bytes, offset + 1);
    if (length < 2 || offset + 1 + length > bytes.length) break;

    const segment = bytes.slice(fillStart, offset + 1 + length);
    if (isRemovableJpegMarker(marker)) {
      removedTypes.push(markerName(marker));
      removedBytes += segment.length;
    } else {
      kept.push(segment);
    }
    offset += 1 + length;

    if (marker === JPEG_SOS) {
      // SOS 头部之后是熵编码扫描数据：不做 marker 解析，逐字节原样保留直到流末尾。
      const scanData = bytes.slice(offset);
      kept.push(scanData);
      ended = scanData.length >= 2 &&
        scanData[scanData.length - 2] === 0xff &&
        scanData[scanData.length - 1] === JPEG_EOI;
      break;
    }
  }

  if (!ended) {
    // 输入截断时补齐 EOI，保证输出仍是合法 JPEG 结束符
    kept.push(new Uint8Array([0xff, JPEG_EOI]));
  }

  return { bytes: concat(kept), removedTypes, removedBytes, valid: true };
}

/**
 * 无损剥离 PNG 元数据 chunks；所有保留 chunk 的 data 与 CRC 均原样拷贝。
 */
export function stripPngMetadata(bytes: Uint8Array): StripResult {
  const invalid: StripResult = { bytes: bytes.slice(), removedTypes: [], removedBytes: 0, valid: false };
  if (!startsWith(bytes, PNG_SIGNATURE)) return invalid;

  const kept: Uint8Array[] = [bytes.slice(0, PNG_SIGNATURE.length)];
  const removedTypes: string[] = [];
  let removedBytes = 0;
  let offset = PNG_SIGNATURE.length;

  while (offset + 12 <= bytes.length) {
    const length = readU32(bytes, offset);
    if (length > bytes.length - offset - 12) break;
    const type = String.fromCharCode(
      bytes[offset + 4]!,
      bytes[offset + 5]!,
      bytes[offset + 6]!,
      bytes[offset + 7]!,
    );
    const chunk = bytes.slice(offset, offset + 12 + length);
    if (PNG_METADATA_CHUNKS.has(type)) {
      removedTypes.push(type);
      removedBytes += chunk.length;
    } else {
      kept.push(chunk);
    }
    offset += 12 + length;
    if (type === 'IEND') break;
  }

  return { bytes: concat(kept), removedTypes, removedBytes, valid: true };
}

/** 自动识别格式并执行零重编码剥离。 */
export function stripMetadata(bytes: Uint8Array): StripResult {
  const format = detectImageFormat(bytes);
  if (format === 'jpeg') return stripJpegMetadata(bytes);
  if (format === 'png') return stripPngMetadata(bytes);
  return { bytes: bytes.slice(), removedTypes: [], removedBytes: 0, valid: false };
}
