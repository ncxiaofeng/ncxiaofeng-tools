import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  generatePassword,
  getRandomValues,
  randomInt,
  ulid,
  uuidv4,
  type PasswordOptions,
} from './generator';

const BASE: PasswordOptions = {
  length: 16,
  uppercase: true,
  lowercase: true,
  digits: true,
  symbols: false,
  excludeAmbiguous: true,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('password-uuid 随机生成器', () => {
  it('仅数字字符集时只产生数字，且排除易混淆字符', () => {
    const result = generatePassword({
      ...BASE,
      length: 64,
      uppercase: false,
      lowercase: false,
      digits: true,
      excludeAmbiguous: false,
    });
    expect(result.value).toMatch(/^\d{64}$/);

    const clean = generatePassword({
      ...BASE,
      length: 96,
      uppercase: false,
      lowercase: false,
      digits: true,
      excludeAmbiguous: true,
    });
    expect(clean.value).toMatch(/^[23456789]{96}$/);
  });

  it('保证每种所选字符集至少出现一个字符', () => {
    for (let i = 0; i < 50; i += 1) {
      const value = generatePassword({ ...BASE, length: 32, symbols: true }).value;
      expect(value).toMatch(/[A-Z]/);
      expect(value).toMatch(/[a-z]/);
      expect(value).toMatch(/[0-9]/);
      expect(value).toMatch(/[!@#$%^&*()\-_=+\[\]{};:,.?\/]/);
      expect(value.length).toBe(32);
    }
    const clean = generatePassword({ ...BASE, length: 64, symbols: true }).value;
    expect(/[0Oo1lI]/.test(clean)).toBe(false);
  });

  it('长度越界与未选择字符集均抛出中文错误', () => {
    expect(() => generatePassword({ ...BASE, length: 3 })).toThrow('密码长度需在 4 到 128 之间');
    expect(() => generatePassword({ ...BASE, length: 129 })).toThrow('密码长度需在 4 到 128 之间');
    expect(() =>
      generatePassword({ ...BASE, uppercase: false, lowercase: false, digits: false }),
    ).toThrow('请至少选择一种字符集');
  });

  it('熵值按字符集大小精确计算并映射强度', () => {
    const lowerOnly = generatePassword({
      ...BASE,
      length: 12,
      uppercase: false,
      digits: false,
      excludeAmbiguous: false,
    });
    expect(lowerOnly.entropyBits).toBeCloseTo(12 * Math.log2(26), 10);

    const full = generatePassword({ ...BASE, length: 32, symbols: true, excludeAmbiguous: false });
    const charsetSize = 26 + 26 + 10 + 24;
    expect(full.entropyBits).toBeCloseTo(32 * Math.log2(charsetSize), 10);
    expect(full.score).toBe(4);
    expect(full.label).toBe('极强');

    const weak = generatePassword({
      ...BASE,
      length: 4,
      uppercase: false,
      lowercase: true,
      digits: false,
    });
    expect(weak.score).toBe(0);
    expect(weak.label).toBe('极弱');
  });

  it('randomInt 落在范围内且无取模偏差的边界值', () => {
    for (let i = 0; i < 100; i += 1) {
      const value = randomInt(7);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(7);
    }
    expect(randomInt(1)).toBe(0);
    expect(() => randomInt(0)).toThrow();
    expect(() => randomInt(-1)).toThrow();
  });

  it('uuidv4 格式、版本位与变体位正确', () => {
    const pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    for (let i = 0; i < 100; i += 1) {
      expect(uuidv4()).toMatch(pattern);
    }
  });

  it('ulid 长度为 26、仅含 Crockford 字符且首字母为 0-7', () => {
    const pattern = /^[0-7][0123456789ABCDEFGHJKMNPQRSTVWXYZ]{25}$/;
    for (let i = 0; i < 100; i += 1) {
      expect(ulid()).toMatch(pattern);
    }
  });

  it('安全随机不可用时的错误信息清晰', () => {
    vi.stubGlobal('crypto', undefined);
    expect(() => getRandomValues(new Uint8Array(4))).toThrow('当前环境不支持安全随机数');
    expect(() => uuidv4()).toThrow('当前环境不支持安全随机数');
  });

  it('确定性 stub 下结果可复现', () => {
    const stub = () => {
      let counter = 0;
      vi.stubGlobal('crypto', {
        getRandomValues: (array: Uint8Array) => {
          for (let i = 0; i < array.length; i += 1) {
            array[i] = counter % 256;
            counter += 1;
          }
          return array;
        },
      });
    };

    stub();
    const firstUuid = uuidv4();
    stub();
    const secondUuid = uuidv4();
    expect(firstUuid).toBe('00010203-0405-4607-8809-0a0b0c0d0e0f');
    expect(secondUuid).toBe(firstUuid);

    stub();
    const firstPassword = generatePassword({ ...BASE, length: 8, digits: true, uppercase: false, lowercase: false }).value;
    stub();
    const secondPassword = generatePassword({ ...BASE, length: 8, digits: true, uppercase: false, lowercase: false }).value;
    expect(firstPassword).toBe(secondPassword);
    expect(firstPassword).toMatch(/^\d+$/);
  });
});
