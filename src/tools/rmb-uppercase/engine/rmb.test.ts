import { describe, expect, it } from 'vitest';
import { toRmbUppercase } from './rmb';

describe('rmb-uppercase 人民币大写引擎', () => {
  const requiredCases: Array<[number, string]> = [
    [0, '零元整'],
    [10050.08, '壹万零伍拾元零捌分'],
    [100000000, '壹亿元整'],
    [0.5, '零元伍角整'],
    [-1, '负壹元整'],
    [1000000000000, '壹万亿元整'],
    [1000001, '壹佰万零壹元整'],
    [10.01, '壹拾元零壹分'],
    [123456789.56, '壹亿贰仟叁佰肆拾伍万陆仟柒佰捌拾玖元伍角陆分'],
  ];

  it.each(requiredCases)('金额 %d 转换为 %s', (amount, expected) => {
    expect(toRmbUppercase(amount)).toBe(expected);
  });

  it.each([
    [1, '壹元整'],
    [10, '壹拾元整'],
    [11, '壹拾壹元整'],
    [100, '壹佰元整'],
    [1000, '壹仟元整'],
    [10001, '壹万零壹元整'],
    [1000000001, '壹拾亿零壹元整'],
  ] as Array<[number, string]>)('整数边界 %d → %s', (amount, expected) => {
    expect(toRmbUppercase(amount)).toBe(expected);
  });

  it('连续零只保留一个「零」', () => {
    expect(toRmbUppercase(1000001)).toBe('壹佰万零壹元整');
    expect(toRmbUppercase(1000000001)).toBe('壹拾亿零壹元整');
    expect(toRmbUppercase(100000000)).toBe('壹亿元整');
    expect(toRmbUppercase(1000000000000)).toBe('壹万亿元整');
  });

  it('角分模式覆盖仅有角、仅有分与角分齐全', () => {
    expect(toRmbUppercase(1.5)).toBe('壹元伍角整');
    expect(toRmbUppercase(0.01)).toBe('零元零壹分');
    expect(toRmbUppercase(1.01)).toBe('壹元零壹分');
    expect(toRmbUppercase(1.56)).toBe('壹元伍角陆分');
    expect(toRmbUppercase(10050.08)).toBe('壹万零伍拾元零捌分');
  });

  it('负数与小数同时出现时保留负号', () => {
    expect(toRmbUppercase(-1234.56)).toBe('负壹仟贰佰叁拾肆元伍角陆分');
    expect(toRmbUppercase(-0.01)).toBe('负零元零壹分');
    expect(toRmbUppercase(-0.5)).toBe('负零元伍角整');
  });

  it('负零按零处理', () => {
    expect(toRmbUppercase(-0)).toBe('零元整');
    expect(toRmbUppercase('-0.00')).toBe('零元整');
  });

  it('支持万亿级以上的大额', () => {
    expect(toRmbUppercase(1e16)).toBe('壹京元整');
    expect(toRmbUppercase('10000000000000000')).toBe('壹京元整');
  });

  it('字符串输入避免浮点精度损失', () => {
    expect(toRmbUppercase('10050.08')).toBe('壹万零伍拾元零捌分');
    expect(toRmbUppercase('123456789.56')).toBe(
      '壹亿贰仟叁佰肆拾伍万陆仟柒佰捌拾玖元伍角陆分',
    );
    expect(toRmbUppercase('00010050.080')).toBe('壹万零伍拾元零捌分');
  });

  it('字符串输入的尾随小数点按整数处理', () => {
    expect(toRmbUppercase('123.')).toBe('壹佰贰拾叁元整');
    expect(toRmbUppercase('0.')).toBe('零元整');
    expect(toRmbUppercase('+100.')).toBe('壹佰元整');
    expect(toRmbUppercase('.5')).toBe('零元伍角整');
  });

  it('非法金额抛出「金额无效」', () => {
    for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => toRmbUppercase(invalid)).toThrow('金额无效');
    }
    for (const invalid of ['', '   ', 'abc', '1.2.3', '12a', '1e3', '-']) {
      expect(() => toRmbUppercase(invalid)).toThrow('金额无效');
    }
  });
});
