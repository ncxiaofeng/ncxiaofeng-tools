import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  base64ToUtf8,
  fromUnicodeEscape,
  toUnicodeEscape,
  urlDecode,
  urlEncode,
  utf8ToBase64,
} from './codec';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('codec-hash 编解码引擎', () => {
  it('中文 Base64 编解码往返与已知向量一致', () => {
    expect(utf8ToBase64('中文测试')).toBe('5Lit5paH5rWL6K+V');
    expect(base64ToUtf8('5Lit5paH5rWL6K+V')).toBe('中文测试');
    expect(base64ToUtf8(utf8ToBase64('中文测试 😀 Hello'))).toBe('中文测试 😀 Hello');
  });

  it('URL 编解码支持中文与空格且往返无损', () => {
    expect(urlEncode('中文 测试')).toBe('%E4%B8%AD%E6%96%87%20%E6%B5%8B%E8%AF%95');
    expect(urlDecode('%E4%B8%AD%E6%96%87%20%E6%B5%8B%E8%AF%95')).toBe('中文 测试');
    expect(urlDecode(urlEncode('中文 / ? & = 😀'))).toBe('中文 / ? & = 😀');
  });

  it('URL 解码遇到非法百分号序列时抛出', () => {
    expect(() => urlDecode('%E4%B8%AD%ZZ')).toThrow();
  });

  it('Unicode 转义往返保留 emoji 代理对与反斜杠', () => {
    expect(toUnicodeEscape('你好😀')).toBe('\\u4F60\\u597D\\uD83D\\uDE00');
    expect(toUnicodeEscape('a\\b\nc')).toBe('a\\\\b\\u000Ac');
    expect(fromUnicodeEscape('\\u4F60\\u597D\\uD83D\\uDE00')).toBe('你好😀');
    expect(fromUnicodeEscape('\\u{1F600}')).toBe('😀');
    expect(fromUnicodeEscape(toUnicodeEscape('中文 😀 a\\b'))).toBe('中文 😀 a\\b');
  });

  it('非法 Unicode 转义按字面保留', () => {
    expect(fromUnicodeEscape('\\uZZZZ\\u123\\u{110000}')).toBe('\\uZZZZ\\u123\\u{110000}');
  });

  it('非法 Base64 字符串抛出「无效的 Base64 字符串」', () => {
    expect(() => base64ToUtf8('@@@@')).toThrow('无效的 Base64 字符串');
    expect(() => base64ToUtf8('abc')).toThrow('无效的 Base64 字符串');
    expect(() => base64ToUtf8('a===')).toThrow('无效的 Base64 字符串');
    expect(() => base64ToUtf8('ab=c')).toThrow('无效的 Base64 字符串');
  });

  it('btoa / atob 缺失时手工回退仍正确', () => {
    vi.stubGlobal('btoa', undefined);
    vi.stubGlobal('atob', undefined);
    expect(utf8ToBase64('中文测试')).toBe('5Lit5paH5rWL6K+V');
    expect(utf8ToBase64('a')).toBe('YQ==');
    expect(utf8ToBase64('ab')).toBe('YWI=');
    expect(utf8ToBase64('abc')).toBe('YWJj');
    expect(base64ToUtf8('5Lit5paH5rWL6K+V')).toBe('中文测试');
    expect(base64ToUtf8('YQ==')).toBe('a');
    expect(base64ToUtf8('YWI=')).toBe('ab');
    expect(base64ToUtf8('YWJj')).toBe('abc');
  });

  it('超长输入分块编码不溢出且可还原', () => {
    const long = '中文abc😀'.repeat(20000);
    expect(base64ToUtf8(utf8ToBase64(long))).toBe(long);
  });
});
