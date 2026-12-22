import * as exifr from 'exifr';

/**
 * EXIF 解析 / 格式化纯逻辑层。
 * 本模块不依赖 DOM，可在 Node 环境下直接单测。
 */

export interface ExifSnapshot {
  /** 规范化后的短品牌名（如 NIKON），用于排版与品牌匹配。 */
  make: string;
  /** 原始厂商名（如 NIKON CORPORATION），供专业底栏副行自然展示。 */
  rawMake: string;
  model: string;
  lens: string;
  focalLength: string;
  focalLength35: string;
  aperture: string;
  shutter: string;
  iso: string;
  dateTime: string;
  colorSpace: string;
  hasP3Profile: boolean;
  hasGps: boolean;
  raw: Record<string, unknown>;
}

const emptySnapshot = (): ExifSnapshot => ({
  make: '',
  rawMake: '',
  model: '',
  lens: '',
  focalLength: '',
  focalLength35: '',
  aperture: '',
  shutter: '',
  iso: '',
  dateTime: '',
  colorSpace: 'sRGB',
  hasP3Profile: false,
  hasGps: false,
  raw: {},
});

function readTag(raw: Record<string, unknown>, ...names: string[]): unknown {
  for (const name of names) {
    if (raw[name] !== undefined && raw[name] !== null && raw[name] !== '') return raw[name];
  }
  return undefined;
}

function asString(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number') return String(value);
  return '';
}

function asNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const match = value.trim().match(/^(-?\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?$/);
    if (!match) return NaN;
    const numerator = Number(match[1]);
    const denominator = match[2] ? Number(match[2]) : 1;
    return denominator === 0 ? NaN : numerator / denominator;
  }
  return NaN;
}

/** 品牌规范化：去除公司后缀与重复空格，统一为大写短品牌名。 */
export function normalizeMake(make: string): string {
  let value = asString(make).toUpperCase().replace(/\s+/g, ' ');
  if (!value) return '';
  const suffixes = [
    ' CORPORATION',
    ' CORP.',
    ' CORP',
    ' CO., LTD.',
    ' CO.,LTD',
    ' CO., LTD',
    ' CO. LTD.',
    ' LTD.',
    ' LTD',
    ' INC.',
    ' INC',
  ];
  for (const suffix of suffixes) {
    if (value.endsWith(suffix)) {
      value = value.slice(0, -suffix.length);
      break;
    }
  }
  const aliases: Record<string, string> = {
    'NIKON': 'NIKON',
    'NIKON CORP': 'NIKON',
    'FUJIFILM': 'FUJIFILM',
    'FUJI PHOTO FILM CO.': 'FUJIFILM',
    'OLYMPUS IMAGING CORP.': 'OLYMPUS',
    'OLYMPUS IMAGING CORP': 'OLYMPUS',
    'OM SYSTEM': 'OM SYSTEM',
    'PANASONIC': 'PANASONIC',
    'RICOH IMAGING COMPANY, LTD.': 'RICOH',
    'APPLE': 'APPLE',
  };
  return aliases[value] ?? value;
}

/**
 * 机型去重：保留机型本身的品牌前缀；若机型不含品牌，则补上规范化品牌。
 * 例：NIKON CORPORATION + NIKON D7000 => NIKON D7000（不会变成 NIKON NIKON D7000）。
 */
export function composeCameraTitle(make: string, model: string): string {
  const brand = normalizeMake(make);
  const cleanModel = asString(model).replace(/\s+/g, ' ');
  if (!brand) return cleanModel;
  if (!cleanModel) return brand;
  const modelUpper = cleanModel.toUpperCase();
  const brandTokens = brand.split(' ').filter(Boolean);
  const startsWithBrand = brandTokens.every((token) => modelUpper.startsWith(`${token} `)) ||
    modelUpper === brand;
  if (startsWithBrand || modelUpper.includes(brand)) return cleanModel;
  return `${brand} ${cleanModel}`;
}

/** 快门：<1s 用精准倒数分数，>=1s 用最多两位小数。 */
export function formatShutter(value: unknown): string {
  const seconds = asNumber(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  if (seconds >= 1) {
    const text = Number(seconds.toFixed(2)).toString();
    return `${text}s`;
  }
  const denominator = Math.round(1 / seconds);
  if (denominator <= 0) return '';
  return `1/${denominator}s`;
}

/** 光圈：去掉多余尾零，f/11、f/1.8。 */
export function formatAperture(value: unknown): string {
  const fNumber = asNumber(value);
  if (!Number.isFinite(fNumber) || fNumber <= 0) return '';
  return `f/${Number(fNumber.toFixed(2))}`;
}

/** 焦距：可选择 35mm 等效焦距；保留最多一位小数。 */
export function formatFocalLength(value: unknown, use35mm = false, equivalent?: unknown): string {
  const source = use35mm && equivalent !== undefined && asNumber(equivalent) > 0 ? equivalent : value;
  const mm = asNumber(source);
  if (!Number.isFinite(mm) || mm <= 0) return '';
  return `${Number(mm.toFixed(1))}mm`;
}

/** ISO：ISO100。 */
export function formatIso(value: unknown): string {
  const iso = asNumber(value);
  if (!Number.isFinite(iso) || iso <= 0) return '';
  return `ISO${Math.round(iso)}`;
}

/** 拍摄日期：2026:12:22 20:15:00 -> 2026.12.22 20:15。 */
export function formatDateTime(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${value.getFullYear()}.${pad(value.getMonth() + 1)}.${pad(value.getDate())} ${pad(value.getHours())}:${pad(value.getMinutes())}`;
  }
  const text = asString(value);
  const match = text.match(/(\d{4})[:/-](\d{2})[:/-](\d{2})[ T](\d{2}):(\d{2})/);
  if (!match) return text;
  return `${match[1]}.${match[2]}.${match[3]} ${match[4]}:${match[5]}`;
}

/**
 * 广色域提示：在 JPEG APP2 ICC_PROFILE 或 PNG iCCP 中查找 Display P3 描述。
 * 纯字节扫描，无需解码整个 ICC profile。
 */
export function detectP3(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  let text = '';
  const chunk = 4096;
  for (let i = 0; i < bytes.length; i += chunk) {
    text += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return /display[ _-]?p3/i.test(text);
}

function colorSpaceLabel(value: unknown, hasP3: boolean): string {
  if (hasP3) return 'Display P3';
  const code = asNumber(value);
  if (code === 1) return 'sRGB';
  if (code === 65535) return '未校准 / 广色域';
  return 'sRGB';
}

/** 从 exifr 结果中判断是否存在 GPS 信息。 */
export function snapshotHasGps(raw: Record<string, unknown>): boolean {
  const gps = readTag(raw, 'gps', 'GPS');
  if (gps && typeof gps === 'object') {
    const nested = gps as Record<string, unknown>;
    if (nested.latitude !== undefined || nested.longitude !== undefined) return true;
    if (Object.keys(nested).some((key) => /^gps/i.test(key))) return true;
  }
  return ['GPSLatitude', 'GPSLongitude', 'latitude', 'longitude', 'GPSVersionID'].some(
    (key) => raw[key] !== undefined && raw[key] !== null,
  );
}

/** 解析图片字节流，产出可直接用于 UI 与绘图的 EXIF 快照。 */
export async function parseExif(bytes: Uint8Array | ArrayBuffer): Promise<ExifSnapshot> {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const snapshot = emptySnapshot();
  snapshot.hasP3Profile = detectP3(view);

  let raw: Record<string, unknown> = {};
  try {
    const parsed = await exifr.parse(view, {
      tiff: true,
      ifd1: false,
      exif: true,
      gps: true,
      interop: false,
      xmp: false,
      iptc: false,
      translateKeys: true,
      translateValues: true,
      reviveValues: true,
      mergeOutput: true,
    });
    if (parsed && typeof parsed === 'object') raw = parsed as Record<string, unknown>;
  } catch {
    // 无 EXIF / 损坏 EXIF 均优雅降级为空快照。
  }

  snapshot.raw = raw;
  const make = asString(readTag(raw, 'Make'));
  const model = asString(readTag(raw, 'Model'));
  snapshot.make = normalizeMake(make);
  snapshot.rawMake = asString(make).replace(/\s+/g, ' ');
  snapshot.model = composeCameraTitle(make, model);
  snapshot.lens = asString(readTag(raw, 'LensModel', 'Lens', 'LensInfo'));
  snapshot.focalLength = formatFocalLength(readTag(raw, 'FocalLength'));
  snapshot.focalLength35 = formatFocalLength(
    readTag(raw, 'FocalLengthIn35mmFormat'),
    false,
  );
  snapshot.aperture = formatAperture(readTag(raw, 'FNumber'));
  snapshot.shutter = formatShutter(readTag(raw, 'ExposureTime'));
  snapshot.iso = formatIso(readTag(raw, 'ISO', 'ISOSpeedRatings', 'PhotographicSensitivity'));
  snapshot.dateTime = formatDateTime(readTag(raw, 'DateTimeOriginal', 'DateTimeDigitized', 'DateTime'));
  snapshot.colorSpace = colorSpaceLabel(readTag(raw, 'ColorSpace'), snapshot.hasP3Profile);
  snapshot.hasGps = snapshotHasGps(raw);
  return snapshot;
}

/** File -> 字节流 -> EXIF 快照的便捷封装。 */
export async function parseExifFromFile(file: File | Blob): Promise<ExifSnapshot> {
  return parseExif(new Uint8Array(await file.arrayBuffer()));
}
