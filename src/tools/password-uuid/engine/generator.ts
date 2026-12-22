/** 纯 TS 随机生成器：安全随机密码、UUID v4 与 ULID（无 React / DOM 依赖，严禁 Math.random）。 */

export interface PasswordOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  digits: boolean;
  symbols: boolean;
  excludeAmbiguous: boolean;
}

export interface PasswordResult {
  value: string;
  entropyBits: number;
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
}

const UPPERCASE = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWERCASE = 'abcdefghijklmnopqrstuvwxyz';
const DIGITS = '0123456789';
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/';
const AMBIGUOUS = '0Oo1lI';
const ULID_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const UINT32_RANGE = 0x100000000;

/** 使用加密学安全随机数；不可用时抛错，绝不回退到 Math.random。 */
export function getRandomValues(array: Uint8Array): Uint8Array {
  const crypto = globalThis.crypto;
  if (!crypto || typeof crypto.getRandomValues !== 'function') {
    throw new Error('当前环境不支持安全随机数');
  }
  return crypto.getRandomValues(array);
}

/** 拒绝采样生成 [0, maxExclusive) 均匀随机整数，无取模偏差。 */
export function randomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > UINT32_RANGE) {
    throw new Error('随机范围无效');
  }
  if (maxExclusive === 1) return 0;
  const limit = Math.floor(UINT32_RANGE / maxExclusive) * maxExclusive;
  const buffer = new Uint8Array(4);
  let value = 0;
  do {
    getRandomValues(buffer);
    value =
      ((buffer[0]! << 24) | (buffer[1]! << 16) | (buffer[2]! << 8) | buffer[3]!) >>> 0;
  } while (value >= limit);
  return value % maxExclusive;
}

function pick(pool: string): string {
  return pool[randomInt(pool.length)]!;
}

function stripAmbiguous(pool: string): string {
  let result = '';
  for (const char of pool) {
    if (!AMBIGUOUS.includes(char)) result += char;
  }
  return result;
}

function rate(entropyBits: number): { score: PasswordResult['score']; label: string } {
  if (entropyBits < 20) return { score: 0, label: '极弱' };
  if (entropyBits < 40) return { score: 1, label: '弱' };
  if (entropyBits < 60) return { score: 2, label: '中等' };
  if (entropyBits < 80) return { score: 3, label: '强' };
  return { score: 4, label: '极强' };
}

/** 按配置生成高强度密码并附带熵值与强度评级。 */
export function generatePassword(options: PasswordOptions): PasswordResult {
  const { length, uppercase, lowercase, digits, symbols, excludeAmbiguous } = options;
  if (!Number.isInteger(length) || length < 4 || length > 128) {
    throw new Error('密码长度需在 4 到 128 之间');
  }

  const pools: string[] = [];
  if (uppercase) pools.push(UPPERCASE);
  if (lowercase) pools.push(LOWERCASE);
  if (digits) pools.push(DIGITS);
  if (symbols) pools.push(SYMBOLS);
  if (pools.length === 0) {
    throw new Error('请至少选择一种字符集');
  }

  const selected = excludeAmbiguous ? pools.map(stripAmbiguous) : pools;
  if (selected.some((pool) => pool.length === 0)) {
    throw new Error('所选字符集在排除易混淆字符后为空');
  }
  const charset = selected.join('');
  const entropyBits = length * Math.log2(charset.length);

  const chars: string[] = [];
  for (const pool of selected) {
    chars.push(pick(pool));
  }
  while (chars.length < length) {
    chars.push(pick(charset));
  }

  // Fisher-Yates 洗牌，索引同样来自拒绝采样。
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    const temp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = temp;
  }

  const { score, label } = rate(entropyBits);
  return { value: chars.join(''), entropyBits, score, label };
}

/** 生成符合 RFC 4122 的 UUID v4（版本位 4、变体位 10）。 */
export function uuidv4(): string {
  const bytes = new Uint8Array(16);
  getRandomValues(bytes);
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex: string[] = [];
  for (const byte of bytes) hex.push(byte.toString(16).padStart(2, '0'));
  return (
    `${hex[0]}${hex[1]}${hex[2]}${hex[3]}-${hex[4]}${hex[5]}-` +
    `${hex[6]}${hex[7]}-${hex[8]}${hex[9]}-${hex[10]}${hex[11]}${hex[12]}${hex[13]}${hex[14]}${hex[15]}`
  );
}

/** 生成 ULID：48 位毫秒时间戳 + 80 位安全随机数，Crockford Base32 大写 26 位。 */
export function ulid(): string {
  const timestamp = Date.now();
  const timeBytes = new Uint8Array(6);
  let remaining = timestamp;
  for (let i = 5; i >= 0; i -= 1) {
    timeBytes[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }

  const randomBytes = new Uint8Array(10);
  getRandomValues(randomBytes);

  const combined = new Uint8Array(16);
  combined.set(timeBytes, 0);
  combined.set(randomBytes, 6);

  let value = 0n;
  for (const byte of combined) value = (value << 8n) | BigInt(byte);
  let out = '';
  for (let i = 0; i < 26; i += 1) {
    out = ULID_ALPHABET[Number(value & 31n)]! + out;
    value >>= 5n;
  }
  return out;
}
