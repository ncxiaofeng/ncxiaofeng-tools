import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCrypto, md5, sha1, sha256, sha512 } from './hash';

const oracle = (algorithm: string, value: string): string =>
  createHash(algorithm).update(value, 'utf8').digest('hex');

const SAMPLES = ['', 'abc', 'hello world', '中文', '中文测试 😀', 'a'.repeat(1000), 'x'.repeat(200)];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('codec-hash 摘要引擎', () => {
  it('MD5 已知向量正确', () => {
    expect(md5('')).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(md5('abc')).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(md5('hello world')).toBe('5eb63bbbe01eeed093cb22bb8f5acdc3');
  });

  it('SHA-1 / SHA-256 / SHA-512 已知向量正确', async () => {
    expect(await sha1('abc')).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
    expect(await sha256('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    expect(await sha256('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    const abc512 = await sha512('abc');
    expect(abc512).toMatch(/^ddaf35a193617abacc417349ae204131[0-9a-f]{96}$/);
    expect(abc512).toBe(oracle('sha512', 'abc'));
  });

  it('所有算法与 node:crypto 标准实现一致（含中文与长文本）', async () => {
    for (const sample of SAMPLES) {
      expect(md5(sample)).toBe(oracle('md5', sample));
      expect(await sha1(sample)).toBe(oracle('sha1', sample));
      expect(await sha256(sample)).toBe(oracle('sha256', sample));
      expect(await sha512(sample)).toBe(oracle('sha512', sample));
    }
  });

  it('Web Crypto 缺失时纯 TS 回退结果依然正确', async () => {
    vi.stubGlobal('crypto', { subtle: undefined });
    for (const sample of SAMPLES) {
      expect(md5(sample)).toBe(oracle('md5', sample));
      expect(await sha1(sample)).toBe(oracle('sha1', sample));
      expect(await sha256(sample)).toBe(oracle('sha256', sample));
      expect(await sha512(sample)).toBe(oracle('sha512', sample));
    }
  });

  it('getCrypto 在无 Web Crypto 时抛出清晰错误', () => {
    vi.stubGlobal('crypto', undefined);
    expect(() => getCrypto()).toThrow('当前环境不支持 Web Crypto API');
  });
});
