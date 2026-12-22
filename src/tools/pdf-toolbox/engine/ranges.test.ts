import { describe, expect, it } from 'vitest';
import { PageRangeError, formatPageRanges, parsePageRanges } from './ranges';

describe('parsePageRanges 页码范围解析', () => {
  it('解析单页、区间与中文标点，保持输入顺序', () => {
    expect(parsePageRanges('1-3, 5, 8-10', 10)).toEqual([1, 2, 3, 5, 8, 9, 10]);
    expect(parsePageRanges('3，1 - 2, 4', 4)).toEqual([3, 1, 2, 4]);
    expect(parsePageRanges(' 2 – 4 ', 5)).toEqual([2, 3, 4]);
  });

  it('重叠与重复页码去重并保留首次出现的顺序', () => {
    expect(parsePageRanges('3, 1-3, 2, 3-4', 4)).toEqual([3, 1, 2, 4]);
    expect(parsePageRanges('5, 5, 5', 5)).toEqual([5]);
  });

  it('越界页码严格报错', () => {
    expect(() => parsePageRanges('1-4', 3)).toThrow(PageRangeError);
    expect(() => parsePageRanges('1-4', 3)).toThrow(/越界/);
    expect(() => parsePageRanges('0', 3)).toThrow(/正整数/);
    expect(() => parsePageRanges('2-6', 5)).toThrow(/越界/);
  });

  it('非法表达式与倒序区间严格报错', () => {
    expect(() => parsePageRanges('', 5)).toThrow(/请输入页码范围/);
    expect(() => parsePageRanges('1,,2', 5)).toThrow(/空片段/);
    expect(() => parsePageRanges('1,', 5)).toThrow(/空片段/);
    expect(() => parsePageRanges('abc', 5)).toThrow(/无法识别/);
    expect(() => parsePageRanges('1-', 5)).toThrow(/无法识别/);
    expect(() => parsePageRanges('1.5', 5)).toThrow(/无法识别/);
    expect(() => parsePageRanges('4-2', 5)).toThrow(/起点不能大于终点/);
  });

  it('总页数必须为正整数', () => {
    expect(() => parsePageRanges('1', 0)).toThrow(/总页数/);
    expect(() => parsePageRanges('1', 2.5)).toThrow(/总页数/);
    expect(() => parsePageRanges('1', Number.NaN)).toThrow(/总页数/);
  });

  it('formatPageRanges 将连续页码压缩为区间', () => {
    expect(formatPageRanges([1, 2, 3, 5, 8, 9, 10])).toBe('1-3, 5, 8-10');
    expect(formatPageRanges([3, 1, 2])).toBe('1-3');
    expect(formatPageRanges([])).toBe('');
  });
});
