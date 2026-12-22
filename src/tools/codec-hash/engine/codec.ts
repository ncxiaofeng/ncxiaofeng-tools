/** 纯 TS 编解码引擎：Base64 / URL / Unicode 双向转换，无 React / DOM 依赖。 */

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BINARY_CHUNK = 8192;

/** 将字符串编码为 UTF-8 字节；优先 TextEncoder，缺失时手工编码。 */
function utf8Encode(input: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input);
  }
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i += 1) {
    let code = input.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff) {
      const next = input.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
        i += 1;
        bytes.push(
          0xf0 | (code >> 18),
          0x80 | ((code >> 12) & 0x3f),
          0x80 | ((code >> 6) & 0x3f),
          0x80 | (code & 0x3f),
        );
      } else {
        bytes.push(0xef, 0xbf, 0xbd);
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      bytes.push(0xef, 0xbf, 0xbd);
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

/** 将 UTF-8 字节解码为字符串；优先 TextDecoder，缺失时手工解码。 */
function utf8Decode(bytes: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') {
    return new TextDecoder('utf-8').decode(bytes);
  }
  let out = '';
  let i = 0;
  const nextIsContinuation = (index: number): boolean => {
    const value = bytes[index];
    return value !== undefined && (value & 0xc0) === 0x80;
  };
  while (i < bytes.length) {
    const b0 = bytes[i]!;
    if (b0 < 0x80) {
      out += String.fromCharCode(b0);
      i += 1;
    } else if (b0 >= 0xc0 && b0 < 0xe0) {
      if (nextIsContinuation(i + 1)) {
        const b1 = bytes[i + 1]!;
        out += String.fromCharCode(((b0 & 0x1f) << 6) | (b1 & 0x3f));
        i += 2;
      } else {
        out += '\ufffd';
        i += 1;
      }
    } else if (b0 >= 0xe0 && b0 < 0xf0) {
      if (nextIsContinuation(i + 1) && nextIsContinuation(i + 2)) {
        const b1 = bytes[i + 1]!;
        const b2 = bytes[i + 2]!;
        out += String.fromCharCode(((b0 & 0x0f) << 12) | ((b1 & 0x3f) << 6) | (b2 & 0x3f));
        i += 3;
      } else {
        out += '\ufffd';
        i += 1;
      }
    } else if (b0 >= 0xf0 && b0 < 0xf8) {
      if (nextIsContinuation(i + 1) && nextIsContinuation(i + 2) && nextIsContinuation(i + 3)) {
        const b1 = bytes[i + 1]!;
        const b2 = bytes[i + 2]!;
        const b3 = bytes[i + 3]!;
        const code =
          ((b0 & 0x07) << 18) | ((b1 & 0x3f) << 12) | ((b2 & 0x3f) << 6) | (b3 & 0x3f);
        if (code <= 0x10ffff) {
          const value = code - 0x10000;
          out += String.fromCharCode(0xd800 + (value >> 10), 0xdc00 + (value & 0x3ff));
          i += 4;
        } else {
          out += '\ufffd';
          i += 1;
        }
      } else {
        out += '\ufffd';
        i += 1;
      }
    } else {
      out += '\ufffd';
      i += 1;
    }
  }
  return out;
}

/** 分块转换字节为二进制字符串，避免超长输入触发递归参数上限。 */
function bytesToBinary(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += BINARY_CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + BINARY_CHUNK));
  }
  return binary;
}

/** btoa 缺失时的手工 Base64 编码。 */
function binaryToBase64(binary: string): string {
  let out = '';
  for (let i = 0; i < binary.length; i += 3) {
    const b0 = binary.charCodeAt(i);
    const b1 = i + 1 < binary.length ? binary.charCodeAt(i + 1) : -1;
    const b2 = i + 2 < binary.length ? binary.charCodeAt(i + 2) : -1;
    const b1v = b1 < 0 ? 0 : b1;
    const b2v = b2 < 0 ? 0 : b2;
    out += BASE64_ALPHABET[b0 >> 2];
    out += BASE64_ALPHABET[((b0 & 0x03) << 4) | (b1v >> 4)];
    out += b1 < 0 ? '=' : BASE64_ALPHABET[((b1 & 0x0f) << 2) | (b2v >> 6)];
    out += b2 < 0 ? '=' : BASE64_ALPHABET[b2 & 0x3f];
  }
  return out;
}

/** atob 缺失时的手工 Base64 解码。 */
function base64ToBinary(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 4) {
    const chunk = input.slice(i, i + 4);
    const c0 = BASE64_ALPHABET.indexOf(chunk[0] ?? '');
    const c1 = BASE64_ALPHABET.indexOf(chunk[1] ?? '');
    if (c0 < 0 || c1 < 0) throw new Error('无效的 Base64 字符串');
    out += String.fromCharCode((c0 << 2) | (c1 >> 4));
    if (chunk[2] !== '=') {
      const c2 = BASE64_ALPHABET.indexOf(chunk[2] ?? '');
      if (c2 < 0) throw new Error('无效的 Base64 字符串');
      out += String.fromCharCode(((c1 & 0x0f) << 4) | (c2 >> 2));
    }
    if (chunk[3] !== '=') {
      const c2 = BASE64_ALPHABET.indexOf(chunk[2] ?? '');
      const c3 = BASE64_ALPHABET.indexOf(chunk[3] ?? '');
      if (c2 < 0 || c3 < 0) throw new Error('无效的 Base64 字符串');
      out += String.fromCharCode(((c2 & 0x03) << 6) | c3);
    }
  }
  return out;
}

/** 字符串 → Base64（完整 UTF-8，支持中文与 emoji）。 */
export function utf8ToBase64(input: string): string {
  const binary = bytesToBinary(utf8Encode(input));
  return typeof btoa === 'function' ? btoa(binary) : binaryToBase64(binary);
}

/** Base64 → 字符串（校验非法输入，完整 UTF-8 解码）。 */
export function base64ToUtf8(input: string): string {
  const cleaned = input.replace(/\s+/g, '');
  if (cleaned.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned)) {
    throw new Error('无效的 Base64 字符串');
  }
  let binary: string;
  if (typeof atob === 'function') {
    try {
      binary = atob(cleaned);
    } catch {
      throw new Error('无效的 Base64 字符串');
    }
  } else {
    binary = base64ToBinary(cleaned);
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return utf8Decode(bytes);
}

/** URL 百分号编码。 */
export function urlEncode(input: string): string {
  return encodeURIComponent(input);
}

/** URL 百分号解码；非法序列由 decodeURIComponent 抛出。 */
export function urlDecode(input: string): string {
  return decodeURIComponent(input);
}

/** 非 ASCII 字符转为 \uXXXX；代理对保留为两个转义，ASCII 可打印字符保持原样。 */
export function toUnicodeEscape(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code === 0x5c) {
      out += '\\\\';
    } else if (code >= 0x20 && code <= 0x7e) {
      out += input[i];
    } else {
      out += `\\u${code.toString(16).toUpperCase().padStart(4, '0')}`;
    }
  }
  return out;
}

/** 解码 \uXXXX / \u{...}；非法序列按字面保留，\\ 还原为反斜杠。 */
export function fromUnicodeEscape(input: string): string {
  let out = '';
  let i = 0;
  while (i < input.length) {
    const current = input[i]!;
    if (current === '\\' && i + 1 < input.length) {
      const next = input[i + 1]!;
      if (next === '\\') {
        out += '\\';
        i += 2;
        continue;
      }
      if (next === 'u') {
        if (input[i + 2] === '{') {
          const end = input.indexOf('}', i + 3);
          const hex = end === -1 ? '' : input.slice(i + 3, end);
          if (end !== -1 && /^[\da-fA-F]{1,6}$/.test(hex)) {
            const code = parseInt(hex, 16);
            if (code <= 0x10ffff) {
              out += String.fromCodePoint(code);
              i = end + 1;
              continue;
            }
          }
        } else {
          const hex = input.slice(i + 2, i + 6);
          if (/^[\da-fA-F]{4}$/.test(hex)) {
            out += String.fromCharCode(parseInt(hex, 16));
            i += 6;
            continue;
          }
        }
      }
    }
    out += current;
    i += 1;
  }
  return out;
}
