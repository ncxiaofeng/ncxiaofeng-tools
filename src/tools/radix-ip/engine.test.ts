import { describe, expect, it } from 'vitest';
import {
  calculateSubnet,
  classifyIpv4,
  computeBitwise,
  convertAllRadices,
  fromSignedTwosComplement,
  isIpInSubnet,
  parseBigIntInRadix,
  parseCidrAndCalculate,
  parseIpv4,
  toBitArray,
  toggleBit,
  toUnsignedTwosComplement,
} from './engine';

describe('radix-ip 进制与位运算引擎', () => {
  it('2/8/10/16/32/36 进制支持超 64 位大整数精确互转与前缀解析', () => {
    const hugeHex = 'FFFFFFFFFFFFFFFF123456789ABCDEF0';
    const parsed = parseBigIntInRadix(`0x${hugeHex}`, 16);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const all = convertAllRadices(parsed.value);
    expect(all[16]).toBe(hugeHex);

    // 所有进制逆向解析回来必须严格相等
    for (const radix of [2, 8, 10, 16, 32, 36] as const) {
      const roundtrip = parseBigIntInRadix(all[radix], radix);
      expect(roundtrip.ok).toBe(true);
      if (roundtrip.ok) {
        expect(roundtrip.value).toBe(parsed.value);
      }
    }

    // 负数与分隔符容错
    const negBin = parseBigIntInRadix('-0b1101_0110', 2);
    expect(negBin.ok).toBe(true);
    if (negBin.ok) {
      expect(negBin.value).toBe(-214n);
      expect(convertAllRadices(negBin.value)[16]).toBe('-D6');
    }

    // 非法字符拦截
    expect(parseBigIntInRadix('102', 2).ok).toBe(false);
    expect(parseBigIntInRadix('89', 8).ok).toBe(false);
    expect(parseBigIntInRadix('1G', 16).ok).toBe(false);
    expect(parseBigIntInRadix('', 10).ok).toBe(false);
  });

  it('补码转换、二进制位翻转与完整位运算（AND/OR/XOR/NOT/位移）准确', () => {
    expect(toUnsignedTwosComplement(-1n, 8)).toBe(255n);
    expect(fromSignedTwosComplement(255n, 8)).toBe(-1n);
    expect(fromSignedTwosComplement(0x80n, 8)).toBe(-128n);

    expect(toBitArray(0b10110001n, 8)).toEqual([1, 0, 1, 1, 0, 0, 0, 1]);

    // 翻转最低位和最高位
    const flippedLsb = toggleBit(0b10110001n, 0, 8);
    expect(flippedLsb).toBe(0b10110000n);
    const flippedMsb = toggleBit(0b00000001n, 7, 8);
    expect(flippedMsb).toBe(0b10000001n);
    expect(() => toggleBit(0n, 8, 8)).toThrow(RangeError);

    // 8 位位运算（含逻辑右移 vs 算术右移对比）
    const bw = computeBitwise(0b1000_1100n, 0b0000_1111n, 8, 2);
    expect(bw.aSigned).toBe(-116n);
    expect(bw.and).toBe(0b0000_1100n);
    expect(bw.or).toBe(0b1000_1111n);
    expect(bw.xor).toBe(0b1000_0011n);
    expect(bw.notA).toBe(0b0111_0011n);
    expect(bw.shl).toBe(0b0011_0000n);
    expect(bw.shrLogical).toBe(0b0010_0011n);
    expect(bw.sarArithmetic).toBe(0b1110_0011n);
  });
});

describe('radix-ip IPv4 CIDR 子网计算引擎', () => {
  it('/24 经典网段计算精确无误', () => {
    const res = parseCidrAndCalculate('192.168.1.42/24');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const s = res.subnet;
    expect(s.cidr).toBe('192.168.1.0/24');
    expect(s.network).toBe('192.168.1.0');
    expect(s.broadcast).toBe('192.168.1.255');
    expect(s.mask).toBe('255.255.255.0');
    expect(s.wildcard).toBe('0.0.0.255');
    expect(s.firstHost).toBe('192.168.1.1');
    expect(s.lastHost).toBe('192.168.1.254');
    expect(s.totalAddresses).toBe(256);
    expect(s.usableHosts).toBe(254);
    expect(s.classification.scope).toBe('private');
    expect(s.binary.mask).toBe('11111111.11111111.11111111.00000000');
    expect(isIpInSubnet('192.168.1.254', s)).toBe(true);
    expect(isIpInSubnet('192.168.2.1', s)).toBe(false);
  });

  it('/32、/31（RFC 3021）与 /0 极端前缀边界全部准确', () => {
    const r32 = calculateSubnet('1.1.1.1', 32);
    expect(r32.ok).toBe(true);
    if (!r32.ok) return;
    expect(r32.subnet.mask).toBe('255.255.255.255');
    expect(r32.subnet.wildcard).toBe('0.0.0.0');
    expect(r32.subnet.totalAddresses).toBe(1);
    expect(r32.subnet.usableHosts).toBe(1);
    expect(r32.subnet.firstHost).toBe('1.1.1.1');
    expect(r32.subnet.lastHost).toBe('1.1.1.1');

    const r31 = calculateSubnet('10.255.0.1', 31);
    expect(r31.ok).toBe(true);
    if (!r31.ok) return;
    expect(r31.subnet.network).toBe('10.255.0.0');
    expect(r31.subnet.broadcast).toBe('10.255.0.1');
    expect(r31.subnet.usableHosts).toBe(2);
    expect(r31.subnet.firstHost).toBe('10.255.0.0');
    expect(r31.subnet.lastHost).toBe('10.255.0.1');

    const r0 = calculateSubnet('8.8.8.8', 0);
    expect(r0.ok).toBe(true);
    if (!r0.ok) return;
    expect(r0.subnet.mask).toBe('0.0.0.0');
    expect(r0.subnet.wildcard).toBe('255.255.255.255');
    expect(r0.subnet.network).toBe('0.0.0.0');
    expect(r0.subnet.broadcast).toBe('255.255.255.255');
    expect(r0.subnet.totalAddresses).toBe(4_294_967_296);
    expect(r0.subnet.usableHosts).toBe(4_294_967_294);
    expect(r0.subnet.firstHost).toBe('0.0.0.1');
    expect(r0.subnet.lastHost).toBe('255.255.255.254');
  });

  it('公网、私有内网、回环、链路本地、CGNAT 与组播网段判定准确', () => {
    const scopeOf = (ip: string) => {
      const p = parseIpv4(ip);
      if (!p.ok) throw new Error(p.error);
      return classifyIpv4(p.int).scope;
    };

    expect(scopeOf('10.1.2.3')).toBe('private');
    expect(scopeOf('172.16.0.1')).toBe('private');
    expect(scopeOf('172.31.255.254')).toBe('private');
    expect(scopeOf('172.32.0.1')).toBe('public');
    expect(scopeOf('192.168.100.1')).toBe('private');
    expect(scopeOf('127.0.0.1')).toBe('loopback');
    expect(scopeOf('169.254.10.2')).toBe('link-local');
    expect(scopeOf('100.64.1.1')).toBe('cgnat');
    expect(scopeOf('224.0.0.1')).toBe('multicast');
    expect(scopeOf('203.0.113.5')).toBe('documentation');
    expect(scopeOf('8.8.8.8')).toBe('public');
    expect(scopeOf('1.1.1.1')).toBe('public');
  });

  it('严格拦截各类非法 IPv4 与越界前缀', () => {
    const badIps = [
      '',
      '256.0.0.1',
      '192.168.1',
      '192.168.1.1.1',
      '192.168.01.1',
      '192.168.-1.1',
      '192.168.a.1',
      '192..1.1',
    ];
    for (const ip of badIps) {
      expect(parseIpv4(ip).ok, `非法 IP "${ip}" 应被拦截`).toBe(false);
    }
    expect(calculateSubnet('192.168.1.1', -1).ok).toBe(false);
    expect(calculateSubnet('192.168.1.1', 33).ok).toBe(false);
    expect(parseCidrAndCalculate('192.168.1.1/abc').ok).toBe(false);
  });
});
