/**
 * SVG 预览与转换工坊纯逻辑引擎：
 * - SVG 安全净化（剥离脚本与危险事件属性）
 * - viewBox / width / height 尺寸与字节数解析
 * - 纯本地 SVG 精简压缩（注释 / 元数据 / 编辑器私有属性 / 空白 / 精度）
 * - 一键覆写单色填充（保留 fill="none" 与渐变引用）
 * - 零依赖 PNG-in-ICO 多尺寸二进制封装器（严格符合微软 ICONDIR / ICONDIRENTRY 规范）
 */

export interface SvgMetrics {
  valid: boolean;
  width: number;
  height: number;
  viewBox: string | null;
  bytes: number;
  elementCount: number;
  error?: string;
}

export interface SvgOptimizeOptions {
  removeComments?: boolean;
  removeMetadata?: boolean;
  removeXmlDeclaration?: boolean;
  removeEditorAttrs?: boolean;
  collapseWhitespace?: boolean;
  trimDecimals?: number | null;
}

export interface SvgOptimizeResult {
  output: string;
  originalBytes: number;
  optimizedBytes: number;
  savedBytes: number;
  ratioPercent: number;
}

export interface IcoPngInput {
  size: number;
  pngBytes: Uint8Array;
}

const PNG_MAGIC = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function utf8ByteLength(text: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(text).length;
  }
  return text.length;
}

/** 剥离可能带来 XSS 风险的脚本标签与内联事件处理器，保证预览安全。 */
export function sanitizeSvg(source: string): string {
  let out = source;
  // 移除 <script> / <foreignObject> / <iframe> 标签块
  out = out.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  out = out.replace(/<script\b[^>]*\/>/gi, '');
  out = out.replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, '');
  out = out.replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '');
  // 移除 on*="..." / on*='...' 事件属性
  out = out.replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  // 移除 javascript: 伪协议链接
  out = out.replace(
    /\s+(?:xlink:)?href\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi,
    '',
  );
  return out;
}

function parseCssLength(raw: string | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.endsWith('%')) return null;
  const match = /^([+-]?(?:\d+\.?\d*|\.\d+))(?:px|pt|em|rem|cm|mm|in)?$/i.exec(trimmed);
  if (!match) return null;
  const val = Number(match[1]);
  if (!Number.isFinite(val) || val <= 0) return null;
  const lower = trimmed.toLowerCase();
  if (lower.endsWith('pt')) return Math.round(val * (96 / 72));
  if (lower.endsWith('in')) return Math.round(val * 96);
  if (lower.endsWith('cm')) return Math.round((val * 96) / 2.54);
  if (lower.endsWith('mm')) return Math.round((val * 96) / 25.4);
  return Math.round(val);
}

function extractRootSvgOpenTag(source: string): string | null {
  const match = /<svg\b[^>]*>/i.exec(source);
  return match ? match[0] : null;
}

function readAttr(tag: string, name: string): string | undefined {
  const regex = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const match = regex.exec(tag);
  return match ? (match[1] ?? match[2]) : undefined;
}

/** 解析 SVG 尺寸、viewBox、字节数与矢量图元数量。 */
export function parseSvgMetrics(source: string): SvgMetrics {
  const bytes = utf8ByteLength(source);
  const trimmed = source.trim();
  if (!trimmed) {
    return { valid: false, width: 0, height: 0, viewBox: null, bytes: 0, elementCount: 0, error: '请输入或拖入 SVG 源码' };
  }

  const openTag = extractRootSvgOpenTag(trimmed);
  if (!openTag || !/<\/svg\s*>/i.test(trimmed)) {
    return {
      valid: false,
      width: 0,
      height: 0,
      viewBox: null,
      bytes,
      elementCount: 0,
      error: '未检测到有效的 <svg>…</svg> 根元素',
    };
  }

  const viewBoxRaw = readAttr(openTag, 'viewBox')?.trim() ?? null;
  let vbWidth: number | null = null;
  let vbHeight: number | null = null;
  if (viewBoxRaw) {
    const nums = viewBoxRaw
      .split(/[\s,]+/)
      .map(Number)
      .filter((n) => Number.isFinite(n));
    if (nums.length === 4 && nums[2]! > 0 && nums[3]! > 0) {
      vbWidth = Math.round(nums[2]!);
      vbHeight = Math.round(nums[3]!);
    }
  }

  const attrWidth = parseCssLength(readAttr(openTag, 'width'));
  const attrHeight = parseCssLength(readAttr(openTag, 'height'));

  let width = attrWidth ?? vbWidth ?? 256;
  let height = attrHeight ?? vbHeight ?? 256;

  // 若仅指定单边，则按 viewBox 比例补齐另一边
  if (attrWidth && !attrHeight && vbWidth && vbHeight) {
    height = Math.max(1, Math.round((attrWidth * vbHeight) / vbWidth));
  } else if (!attrWidth && attrHeight && vbWidth && vbHeight) {
    width = Math.max(1, Math.round((attrHeight * vbWidth) / vbHeight));
  }

  const elementMatches = trimmed.match(
    /<(?:path|circle|rect|ellipse|line|polyline|polygon|text|use)\b/gi,
  );

  return {
    valid: true,
    width: Math.max(1, width),
    height: Math.max(1, height),
    viewBox: viewBoxRaw,
    bytes,
    elementCount: elementMatches ? elementMatches.length : 0,
  };
}

/** 纯本地 SVG 精简压缩，返回压缩后源码与压缩率统计。 */
export function optimizeSvg(
  source: string,
  options: SvgOptimizeOptions = {},
): SvgOptimizeResult {
  const {
    removeComments = true,
    removeMetadata = true,
    removeXmlDeclaration = true,
    removeEditorAttrs = true,
    collapseWhitespace = true,
    trimDecimals = 2,
  } = options;

  const originalBytes = utf8ByteLength(source);
  let out = sanitizeSvg(source);

  if (removeXmlDeclaration) {
    out = out.replace(/<\?xml[\s\S]*?\?>/gi, '');
    out = out.replace(/<!DOCTYPE[\s\S]*?>/gi, '');
  }

  if (removeComments) {
    out = out.replace(/<!--[\s\S]*?-->/g, '');
  }

  if (removeMetadata) {
    out = out.replace(/<metadata\b[^>]*>[\s\S]*?<\/metadata>/gi, '');
    out = out.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, '');
    out = out.replace(/<desc\b[^>]*>[\s\S]*?<\/desc>/gi, '');
    // 清理空 <defs></defs>
    out = out.replace(/<defs\b[^>]*>\s*<\/defs>/gi, '');
  }

  if (removeEditorAttrs) {
    // 清理常见设计软件（Inkscape / Sodipodi / Sketch / Figma / Illustrator）导出的无用命名空间属性
    out = out.replace(
      /\s+(?:xmlns:(?:inkscape|sodipodi|sketch|dc|cc|rdf|i|x|graph)|inkscape:[a-z0-9_-]+|sodipodi:[a-z0-9_-]+|sketch:[a-z0-9_-]+|data-name)\s*=\s*(?:"[^"]*"|'[^']*')/gi,
      '',
    );
    out = out.replace(/<sodipodi:namedview\b[^>]*\/?>/gi, '');
    out = out.replace(/<sodipodi:namedview\b[^>]*>[\s\S]*?<\/sodipodi:namedview>/gi, '');
  }

  if (typeof trimDecimals === 'number' && Number.isInteger(trimDecimals) && trimDecimals >= 0) {
    const decimals = Math.min(6, trimDecimals);
    // 仅在 d / points 属性中安全压缩超长浮点小数位，避免误改版本号或文字内容
    out = out.replace(
      /\b(d|points)\s*=\s*("([^"]*)"|'([^']*)')/gi,
      (_full, attrName: string, _quoted: string, dbl: string | undefined, sgl: string | undefined) => {
        const rawVal = dbl ?? sgl ?? '';
        const shortened = rawVal.replace(/(\d+\.\d+)/g, (numStr) => {
          const parsed = Number(numStr);
          if (!Number.isFinite(parsed)) return numStr;
          return Number(parsed.toFixed(decimals)).toString();
        });
        return `${attrName}="${shortened}"`;
      },
    );
  }

  if (collapseWhitespace) {
    out = out
      .replace(/>\s+</g, '><')
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+\/>/g, '/>')
      .replace(/\s+>/g, '>')
      .trim();
  } else {
    out = out.trim();
  }

  const optimizedBytes = utf8ByteLength(out);
  const savedBytes = originalBytes - optimizedBytes;
  const ratioPercent =
    originalBytes > 0 ? Math.round((savedBytes / originalBytes) * 1000) / 10 : 0;

  return {
    output: out,
    originalBytes,
    optimizedBytes,
    savedBytes,
    ratioPercent,
  };
}

/**
 * 一键单色覆写：
 * - 将所有非 none / 非 url(...) 的 fill 与 stroke 替换为目标颜色；
 * - 若根 <svg> 未显式声明 fill，则补充 fill="<color>"，确保未写 fill 的默认黑路径同步变色。
 */
export function applySvgMonochrome(source: string, color: string): string {
  const safeColor = color.trim();
  if (!safeColor) return source;

  let out = sanitizeSvg(source);

  const replacePaintAttr = (attr: 'fill' | 'stroke', input: string): string => {
    const regex = new RegExp(`(\\b${attr}\\s*=\\s*)(?:"([^"]*)"|'([^']*)')`, 'gi');
    return input.replace(
      regex,
      (full, prefix: string, dbl: string | undefined, sgl: string | undefined) => {
        const val = (dbl ?? sgl ?? '').trim().toLowerCase();
        if (val === 'none' || val === 'transparent' || val.startsWith('url(')) {
          return full;
        }
        return `${prefix}"${safeColor}"`;
      },
    );
  };

  out = replacePaintAttr('fill', out);
  out = replacePaintAttr('stroke', out);

  // 处理 style="fill:...;stroke:..."
  out = out.replace(/(\bstyle\s*=\s*)(?:"([^"]*)"|'([^']*)')/gi, (_full, prefix: string, dbl?: string, sgl?: string) => {
    const styleVal = dbl ?? sgl ?? '';
    const rewritten = styleVal.replace(
      /(^|;)\s*(fill|stroke)\s*:\s*([^;]+)/gi,
      (m, sep: string, prop: string, val: string) => {
        const trimmedVal = val.trim().toLowerCase();
        if (trimmedVal === 'none' || trimmedVal === 'transparent' || trimmedVal.startsWith('url(')) {
          return m;
        }
        return `${sep}${prop}:${safeColor}`;
      },
    );
    return `${prefix}"${rewritten}"`;
  });

  // 确保根 <svg> 具有默认 fill
  out = out.replace(/<svg\b([^>]*)>/i, (full, attrs: string) => {
    if (/\bfill\s*=/i.test(attrs)) return full;
    return `<svg${attrs} fill="${safeColor}">`;
  });

  return out;
}

/** 补全 xmlns 与显式宽高，使 SVG 字符串可通过 Image/Blob 稳定栅格化到 Canvas。 */
export function prepareSvgForRaster(source: string, width: number, height: number): string {
  const clean = sanitizeSvg(source).trim();
  return clean.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    let next = attrs;
    if (!/\bxmlns\s*=/i.test(next)) {
      next += ' xmlns="http://www.w3.org/2000/svg"';
    }
    if (/\bwidth\s*=/i.test(next)) {
      next = next.replace(/\bwidth\s*=\s*(?:"[^"]*"|'[^']*')/i, `width="${width}"`);
    } else {
      next += ` width="${width}"`;
    }
    if (/\bheight\s*=/i.test(next)) {
      next = next.replace(/\bheight\s*=\s*(?:"[^"]*"|'[^']*')/i, `height="${height}"`);
    } else {
      next += ` height="${height}"`;
    }
    return `<svg${next}>`;
  });
}

function isPngSignature(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_MAGIC.length) return false;
  for (let i = 0; i < PNG_MAGIC.length; i += 1) {
    if (bytes[i] !== PNG_MAGIC[i]) return false;
  }
  return true;
}

/**
 * 零依赖 PNG-in-ICO 二进制封装（Windows Vista+ / 所有现代浏览器原生支持）：
 * - 6 字节 ICONDIR 头部（Reserved=0, Type=1, Count=N）
 * - N × 16 字节 ICONDIRENTRY 目录表（256px 编码为 0，wPlanes=1，wBitCount=32）
 * - 紧随其后的 N 段完整 PNG 图像数据
 */
export function buildIcoFromPngs(entries: readonly IcoPngInput[]): Uint8Array {
  if (entries.length === 0) {
    throw new Error('至少需要提供一个尺寸的 PNG 图像以生成 ICO');
  }
  if (entries.length > 65535) {
    throw new Error('ICO 图像条目数量超出上限');
  }

  for (const entry of entries) {
    if (!Number.isInteger(entry.size) || entry.size < 1 || entry.size > 256) {
      throw new RangeError(`ICO 单张尺寸必须在 1–256 之间，当前为 ${entry.size}`);
    }
    if (!isPngSignature(entry.pngBytes)) {
      throw new Error(`尺寸 ${entry.size}px 的图像数据不是合法的 PNG 字节流`);
    }
  }

  const headerSize = 6;
  const dirEntrySize = 16;
  const dataOffsetStart = headerSize + entries.length * dirEntrySize;

  let totalBytes = dataOffsetStart;
  for (const entry of entries) {
    totalBytes += entry.pngBytes.byteLength;
  }

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  // ICONDIR header (little-endian)
  view.setUint16(0, 0, true); // idReserved = 0
  view.setUint16(2, 1, true); // idType = 1 (ICO)
  view.setUint16(4, entries.length, true); // idCount

  let currentOffset = dataOffsetStart;
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]!;
    const entryOffset = headerSize + i * dirEntrySize;
    const encodedDim = entry.size === 256 ? 0 : entry.size;

    view.setUint8(entryOffset + 0, encodedDim); // bWidth
    view.setUint8(entryOffset + 1, encodedDim); // bHeight
    view.setUint8(entryOffset + 2, 0); // bColorCount (0 = >=256 colors)
    view.setUint8(entryOffset + 3, 0); // bReserved
    view.setUint16(entryOffset + 4, 1, true); // wPlanes
    view.setUint16(entryOffset + 6, 32, true); // wBitCount (32-bit RGBA)
    view.setUint32(entryOffset + 8, entry.pngBytes.byteLength, true); // dwBytesInRes
    view.setUint32(entryOffset + 12, currentOffset, true); // dwImageOffset

    bytes.set(entry.pngBytes, currentOffset);
    currentOffset += entry.pngBytes.byteLength;
  }

  return bytes;
}

export const SVG_SAMPLES: ReadonlyArray<{ id: string; name: string; code: string }> = [
  {
    id: 'aperture',
    name: '暗房光圈徽标',
    code: `<?xml version="1.0" encoding="UTF-8"?>
<!-- FengTools 示例矢量图形 -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <metadata>FengTools SVG Studio Sample</metadata>
  <rect x="8" y="8" width="112" height="112" rx="28" fill="#111318" />
  <circle cx="64" cy="64" r="34" fill="none" stroke="#F3F4F6" stroke-width="5" />
  <circle cx="64" cy="64" r="14" fill="#D93829" />
  <path d="M64 20 L64 34 M64 94 L64 108 M20 64 L34 64 M94 64 L108 64" stroke="#F3F4F6" stroke-width="4" stroke-linecap="round" />
</svg>`,
  },
  {
    id: 'compass',
    name: '极简指南针',
    code: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">
  <!-- 指南针外环与指针 -->
  <circle cx="48" cy="48" r="40" fill="none" stroke="#111318" stroke-width="4" />
  <polygon points="48,18 57,48 48,43 39,48" fill="#D93829" />
  <polygon points="48,78 39,48 48,53 57,48" fill="#5B616E" />
  <circle cx="48" cy="48" r="4" fill="#FFFFFF" />
</svg>`,
  },
  {
    id: 'monogram',
    name: '瑞士几何方印',
    code: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <rect x="4" y="4" width="56" height="56" rx="12" fill="#D93829" />
  <path d="M20 18 H44 V25 H27 V31 H41 V38 H27 V48 H20 Z" fill="#FFFFFF" />
</svg>`,
  },
];
