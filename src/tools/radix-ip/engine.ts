/**
 * 进制与 IP 子网计算器纯算法引擎：
 * 1. 多进制（2 / 8 / 10 / 16 / 32 / 36）任意精度 BigInt 互转
 * 2. 8 / 16 / 32 / 64 位无符号/补码位运算（AND / OR / XOR / NOT / << / >>> / >>）与二进制位翻转
 * 3. IPv4 CIDR 子网精确计算（含 /0、/31 RFC 3021、/32 边界）、二进制对照与公私/特殊网段识别
 */

export type SupportedRadix = 2 | 8 | 10 | 16 | 32 | 36;
export type BitWidth = 8 | 16 | 32 | 64;

export const SUPPORTED_RADICES: readonly SupportedRadix[] = [2, 8, 10, 16, 32, 36] as const;
export const BIT_WIDTHS: readonly BitWidth[] = [8, 16, 32, 64] as const;

const DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export type ParseRadixResult =
  | { ok: true; value: bigint }
  | { ok: false; error: string };

/**
 * 解析任意精度大整数（支持正负号、可选 0b/0o/0x 前缀、空格或下划线分隔符）。
 */
export function parseBigIntInRadix(input: string, radix: SupportedRadix): ParseRadixResult {
  const cleaned = input.trim().replace(/[\s_]+/g, '');
  if (!cleaned) {
    return { ok: false, error: '请输入数值' };
  }

  let sign = 1n;
  let body = cleaned;
  if (body.startsWith('+')) {
    body = body.slice(1);
  } else if (body.startsWith('-')) {
    sign = -1n;
    body = body.slice(1);
  }

  // 兼容常见字面量前缀
  if (radix === 2 && /^0b/i.test(body)) body = body.slice(2);
  else if (radix === 8 && /^0o/i.test(body)) body = body.slice(2);
  else if (radix === 16 && /^0x/i.test(body)) body = body.slice(2);

  if (!body) {
    return { ok: false, error: '数值不完整' };
  }

  const upper = body.toUpperCase();
  const base = BigInt(radix);
  let acc = 0n;

  for (let i = 0; i < upper.length; i += 1) {
    const ch = upper[i]!;
    const digit = DIGITS.indexOf(ch);
    if (digit < 0 || digit >= radix) {
      return {
        ok: false,
        error: `字符 "${ch}" 不是合法的 ${radix} 进制数字`,
      };
    }
    acc = acc * base + BigInt(digit);
  }

  return { ok: true, value: sign * acc };
}

/** 格式化 BigInt 为目标进制字符串（大写，可选 4 位分组便于阅读）。 */
export function formatBigIntInRadix(
  value: bigint,
  radix: SupportedRadix,
  grouped = false,
): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  let raw = abs.toString(radix).toUpperCase();

  if (grouped && (radix === 2 || radix === 16)) {
    const padLen = Math.ceil(raw.length / 4) * 4;
    raw = raw.padStart(padLen, '0').replace(/(.{4})(?=.)/g, '$1 ');
  }

  return negative && abs !== 0n ? `-${raw}` : raw;
}

/** 一次性转换所有 6 种进制表示。 */
export function convertAllRadices(value: bigint): Record<SupportedRadix, string> {
  return {
    2: formatBigIntInRadix(value, 2),
    8: formatBigIntInRadix(value, 8),
    10: formatBigIntInRadix(value, 10),
    16: formatBigIntInRadix(value, 16),
    32: formatBigIntInRadix(value, 32),
    36: formatBigIntInRadix(value, 36),
  };
}

export function bitMask(width: BitWidth): bigint {
  return (1n << BigInt(width)) - 1n;
}

/** 将任意 BigInt 截断为指定位宽的无符号补码位模式 [0, 2^width - 1]。 */
export function toUnsignedTwosComplement(value: bigint, width: BitWidth): bigint {
  return value & bitMask(width);
}

/** 将指定位宽的无符号位模式解释为有符号二补码整数 [-2^(width-1), 2^(width-1)-1]。 */
export function fromSignedTwosComplement(unsignedValue: bigint, width: BitWidth): bigint {
  const masked = unsignedValue & bitMask(width);
  const signBit = 1n << BigInt(width - 1);
  if ((masked & signBit) !== 0n) {
    return masked - (1n << BigInt(width));
  }
  return masked;
}

/** 导出长度为 width 的二进制位数组（索引 0 为最高位 MSB，即 bit width-1）。 */
export function toBitArray(value: bigint, width: BitWidth): Array<0 | 1> {
  const masked = toUnsignedTwosComplement(value, width);
  const bits: Array<0 | 1> = [];
  for (let bit = width - 1; bit >= 0; bit -= 1) {
    bits.push(((masked >> BigInt(bit)) & 1n) === 1n ? 1 : 0);
  }
  return bits;
}

/** 翻转第 bitIndex 位（0 为最低位 LSB，width - 1 为最高位 MSB），返回新的无符号位宽值。 */
export function toggleBit(value: bigint, bitIndex: number, width: BitWidth): bigint {
  if (!Number.isInteger(bitIndex) || bitIndex < 0 || bitIndex >= width) {
    throw new RangeError(`位索引 ${bitIndex} 超出 ${width} 位范围`);
  }
  const masked = toUnsignedTwosComplement(value, width);
  return (masked ^ (1n << BigInt(bitIndex))) & bitMask(width);
}

export interface BitwiseReport {
  width: BitWidth;
  aUnsigned: bigint;
  aSigned: bigint;
  bUnsigned: bigint;
  bSigned: bigint;
  and: bigint;
  or: bigint;
  xor: bigint;
  notA: bigint;
  shl: bigint;
  shrLogical: bigint;
  sarArithmetic: bigint;
}

/** 指定位宽下的完整位运算矩阵。 */
export function computeBitwise(
  a: bigint,
  b: bigint,
  width: BitWidth,
  shiftAmount = 1,
): BitwiseReport {
  const mask = bitMask(width);
  const aU = a & mask;
  const bU = b & mask;
  const aS = fromSignedTwosComplement(aU, width);
  const bS = fromSignedTwosComplement(bU, width);
  const shift = BigInt(Math.max(0, Math.min(width, Math.floor(shiftAmount))));

  const shl = shift >= BigInt(width) ? 0n : (aU << shift) & mask;
  const shrLogical = shift >= BigInt(width) ? 0n : aU >> shift;
  const sarArithmetic = toUnsignedTwosComplement(aS >> shift, width);

  return {
    width,
    aUnsigned: aU,
    aSigned: aS,
    bUnsigned: bU,
    bSigned: bS,
    and: aU & bU,
    or: aU | bU,
    xor: aU ^ bU,
    notA: ~aU & mask,
    shl,
    shrLogical,
    sarArithmetic,
  };
}

// ============================================================================
// IPv4 CIDR 子网计算引擎
// ============================================================================

export type ParseIpv4Result =
  | { ok: true; int: number; normalized: string; octets: [number, number, number, number] }
  | { ok: false; error: string };

export interface IpClassification {
  scope:
    | 'private'
    | 'loopback'
    | 'link-local'
    | 'cgnat'
    | 'multicast'
    | 'broadcast'
    | 'unspecified'
    | 'documentation'
    | 'reserved'
    | 'public';
  label: string;
  detail: string;
  ipClass: 'A' | 'B' | 'C' | 'D' | 'E';
}

export interface SubnetResult {
  inputIp: string;
  prefix: number;
  cidr: string;
  ipInt: number;
  maskInt: number;
  wildcardInt: number;
  networkInt: number;
  broadcastInt: number;
  mask: string;
  wildcard: string;
  network: string;
  broadcast: string;
  firstHost: string;
  lastHost: string;
  totalAddresses: number;
  usableHosts: number;
  hostRangeNote: string;
  classification: IpClassification;
  ipHex: string;
  binary: {
    ip: string;
    mask: string;
    wildcard: string;
    network: string;
    broadcast: string;
  };
}

export type CalculateSubnetResult =
  | { ok: true; subnet: SubnetResult }
  | { ok: false; error: string };

/** 严格解析 IPv4 点分十进制地址，拦截非法段、超范围与非数字字符。 */
export function parseIpv4(input: string): ParseIpv4Result {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: '请输入 IPv4 地址' };
  }

  const parts = trimmed.split('.');
  if (parts.length !== 4) {
    return { ok: false, error: 'IPv4 地址必须包含 4 个以点分隔的十进制段（例如 192.168.1.1）' };
  }

  const octets: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    const part = parts[i]!;
    if (!/^\d{1,3}$/.test(part)) {
      return { ok: false, error: `第 ${i + 1} 段 "${part}" 必须是 0–255 的纯数字` };
    }
    if (part.length > 1 && part.startsWith('0')) {
      return { ok: false, error: `第 ${i + 1} 段 "${part}" 包含非法前导零` };
    }
    const num = Number(part);
    if (num < 0 || num > 255) {
      return { ok: false, error: `第 ${i + 1} 段数值 ${num} 超出 0–255 范围` };
    }
    octets.push(num);
  }

  const tuple = octets as [number, number, number, number];
  const int =
    ((tuple[0] << 24) | (tuple[1] << 16) | (tuple[2] << 8) | tuple[3]) >>> 0;

  return {
    ok: true,
    int,
    normalized: tuple.join('.'),
    octets: tuple,
  };
}

/** 32 位无符号整数转点分十进制 IPv4。 */
export function intToIpv4(value: number): string {
  const u = value >>> 0;
  return [
    (u >>> 24) & 0xff,
    (u >>> 16) & 0xff,
    (u >>> 8) & 0xff,
    u & 0xff,
  ].join('.');
}

/** 32 位无符号整数转 4 组 8 位二进制字符串（点分）。 */
export function intToBinaryIpv4(value: number): string {
  const u = value >>> 0;
  return [
    ((u >>> 24) & 0xff).toString(2).padStart(8, '0'),
    ((u >>> 16) & 0xff).toString(2).padStart(8, '0'),
    ((u >>> 8) & 0xff).toString(2).padStart(8, '0'),
    (u & 0xff).toString(2).padStart(8, '0'),
  ].join('.');
}

function inRange(ipInt: number, startIp: string, prefix: number): boolean {
  const parsed = parseIpv4(startIp);
  if (!parsed.ok) return false;
  const mask = prefix === 0 ? 0 : ((0xffffffff << (32 - prefix)) >>> 0);
  return ((ipInt & mask) >>> 0) === ((parsed.int & mask) >>> 0);
}

/** 识别 IPv4 所属公网/私网/特殊网段与传统地址类别。 */
export function classifyIpv4(ipInt: number): IpClassification {
  const firstOctet = (ipInt >>> 24) & 0xff;
  const ipClass: IpClassification['ipClass'] =
    firstOctet < 128
      ? 'A'
      : firstOctet < 192
        ? 'B'
        : firstOctet < 224
          ? 'C'
          : firstOctet < 240
            ? 'D'
            : 'E';

  if (inRange(ipInt, '10.0.0.0', 8)) {
    return { scope: 'private', label: '私有内网', detail: 'RFC 1918 · A 类私网（10.0.0.0/8）', ipClass };
  }
  if (inRange(ipInt, '172.16.0.0', 12)) {
    return { scope: 'private', label: '私有内网', detail: 'RFC 1918 · B 类私网（172.16.0.0/12）', ipClass };
  }
  if (inRange(ipInt, '192.168.0.0', 16)) {
    return { scope: 'private', label: '私有内网', detail: 'RFC 1918 · C 类私网（192.168.0.0/16）', ipClass };
  }
  if (inRange(ipInt, '127.0.0.0', 8)) {
    return { scope: 'loopback', label: '本地回环', detail: 'RFC 1122 · Loopback（127.0.0.0/8）', ipClass };
  }
  if (inRange(ipInt, '169.254.0.0', 16)) {
    return { scope: 'link-local', label: '链路本地', detail: 'RFC 3927 · APIPA（169.254.0.0/16）', ipClass };
  }
  if (inRange(ipInt, '100.64.0.0', 10)) {
    return { scope: 'cgnat', label: '运营商级 NAT', detail: 'RFC 6598 · 共享地址空间（100.64.0.0/10）', ipClass };
  }
  if (
    inRange(ipInt, '192.0.2.0', 24) ||
    inRange(ipInt, '198.51.100.0', 24) ||
    inRange(ipInt, '203.0.113.0', 24)
  ) {
    return { scope: 'documentation', label: '文档示例网段', detail: 'RFC 5737 · TEST-NET 保留', ipClass };
  }
  if ((ipInt >>> 0) === 0xffffffff) {
    return { scope: 'broadcast', label: '受限广播', detail: '255.255.255.255/32 本网广播', ipClass };
  }
  if (inRange(ipInt, '224.0.0.0', 4)) {
    return { scope: 'multicast', label: '组播地址', detail: 'RFC 5771 · D 类多播（224.0.0.0/4）', ipClass };
  }
  if (inRange(ipInt, '240.0.0.0', 4)) {
    return { scope: 'reserved', label: '保留网段', detail: 'RFC 1112 · E 类实验保留（240.0.0.0/4）', ipClass };
  }
  if (inRange(ipInt, '0.0.0.0', 8)) {
    return { scope: 'unspecified', label: '当前网络 / 未指定', detail: 'RFC 1122 · 0.0.0.0/8', ipClass };
  }

  return { scope: 'public', label: '公网地址', detail: `互联网可路由公网段（${ipClass} 类）`, ipClass };
}

/** 计算 IPv4 CIDR 子网详情（支持 /0 到 /32 全部前缀边界）。 */
export function calculateSubnet(ipInput: string, prefix: number): CalculateSubnetResult {
  const parsed = parseIpv4(ipInput);
  if (!parsed.ok) return parsed;

  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    return { ok: false, error: `前缀长度必须是 0–32 的整数，当前为 ${prefix}` };
  }

  // 重要：JS 中 << 32 等价于 << 0，必须对 prefix === 0 单独置 0
  const maskInt = prefix === 0 ? 0 : ((0xffffffff << (32 - prefix)) >>> 0);
  const wildcardInt = (~maskInt) >>> 0;
  const networkInt = (parsed.int & maskInt) >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;
  const totalAddresses = Math.pow(2, 32 - prefix);

  let usableHosts: number;
  let firstHostInt: number;
  let lastHostInt: number;
  let hostRangeNote: string;

  if (prefix === 32) {
    usableHosts = 1;
    firstHostInt = networkInt;
    lastHostInt = networkInt;
    hostRangeNote = '单主机路由（/32）';
  } else if (prefix === 31) {
    usableHosts = 2;
    firstHostInt = networkInt;
    lastHostInt = broadcastInt;
    hostRangeNote = '点对点链路（RFC 3021 /31，两端均可作主机）';
  } else {
    usableHosts = totalAddresses - 2;
    firstHostInt = (networkInt + 1) >>> 0;
    lastHostInt = (broadcastInt - 1) >>> 0;
    hostRangeNote = '已扣除网络地址与广播地址';
  }

  const network = intToIpv4(networkInt);
  const broadcast = intToIpv4(broadcastInt);

  return {
    ok: true,
    subnet: {
      inputIp: parsed.normalized,
      prefix,
      cidr: `${network}/${prefix}`,
      ipInt: parsed.int,
      maskInt,
      wildcardInt,
      networkInt,
      broadcastInt,
      mask: intToIpv4(maskInt),
      wildcard: intToIpv4(wildcardInt),
      network,
      broadcast,
      firstHost: intToIpv4(firstHostInt),
      lastHost: intToIpv4(lastHostInt),
      totalAddresses,
      usableHosts,
      hostRangeNote,
      classification: classifyIpv4(parsed.int),
      ipHex: `0x${parsed.int.toString(16).toUpperCase().padStart(8, '0')}`,
      binary: {
        ip: intToBinaryIpv4(parsed.int),
        mask: intToBinaryIpv4(maskInt),
        wildcard: intToBinaryIpv4(wildcardInt),
        network: intToBinaryIpv4(networkInt),
        broadcast: intToBinaryIpv4(broadcastInt),
      },
    },
  };
}

/** 解析形如 "192.168.1.10/24" 的 CIDR 字符串并计算子网。 */
export function parseCidrAndCalculate(cidrInput: string): CalculateSubnetResult {
  const trimmed = cidrInput.trim();
  const slashIdx = trimmed.indexOf('/');
  if (slashIdx < 0) {
    return calculateSubnet(trimmed, 24);
  }
  const ipPart = trimmed.slice(0, slashIdx);
  const prefixPart = trimmed.slice(slashIdx + 1).trim();
  if (!/^\d{1,2}$/.test(prefixPart)) {
    return { ok: false, error: `CIDR 前缀 "/${prefixPart}" 格式无效，应为 0–32 整数` };
  }
  return calculateSubnet(ipPart, Number(prefixPart));
}

/** 检测某 IPv4 是否归属于目标子网。 */
export function isIpInSubnet(candidateIp: string, subnet: SubnetResult): boolean {
  const parsed = parseIpv4(candidateIp);
  if (!parsed.ok) return false;
  return ((parsed.int & subnet.maskInt) >>> 0) === subnet.networkInt;
}

export const SUBNET_PRESETS: ReadonlyArray<{ label: string; ip: string; prefix: number }> = [
  { label: '局域网 /24', ip: '192.168.1.10', prefix: 24 },
  { label: 'A 类私网 /8', ip: '10.0.0.1', prefix: 8 },
  { label: '中型网段 /20', ip: '172.16.12.5', prefix: 20 },
  { label: '点对点 /31', ip: '10.255.0.0', prefix: 31 },
  { label: '单主机 /32', ip: '1.1.1.1', prefix: 32 },
  { label: '本地回环 /8', ip: '127.0.0.1', prefix: 8 },
  { label: '全网默认 /0', ip: '0.0.0.0', prefix: 0 },
] as const;
