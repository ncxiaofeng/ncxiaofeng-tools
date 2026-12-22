import { describe, expect, it } from 'vitest';
import {
  CONSTANT_NAMES,
  FUNCTION_NAMES,
  compileExpression,
  evaluateExpression,
  ExpressionError,
  parseExpression,
} from './parser';

const close = (actual: number, expected: number, digits = 10) => {
  expect(actual).toBeCloseTo(expected, digits);
};

describe('function-plot 安全表达式解析器', () => {
  it('四则运算、括号与优先级正确', () => {
    expect(evaluateExpression('1 + 2 * 3', 0)).toBe(7);
    expect(evaluateExpression('(1 + 2) * 3', 0)).toBe(9);
    expect(evaluateExpression('10 / 4', 0)).toBe(2.5);
    expect(evaluateExpression('2x + 1', 3)).toBe(7);
    expect(evaluateExpression('2(3 + 4)', 0)).toBe(14);
    expect(evaluateExpression('.5x', 10)).toBe(5);
    expect(evaluateExpression('1e3 + 2', 0)).toBe(1002);
  });

  it('幂右结合且一元负号优先级符合数学习惯', () => {
    expect(evaluateExpression('2^3^2', 0)).toBe(512);
    expect(evaluateExpression('2^3^2', 0)).toBe(2 ** (3 ** 2));
    expect(evaluateExpression('2^-2', 0)).toBe(0.25);
    close(evaluateExpression('2^-2', 0), 0.25);
    expect(evaluateExpression('-2^2', 0)).toBe(-4);
    expect(evaluateExpression('(-2)^2', 0)).toBe(4);
    expect(evaluateExpression('-x^2', 3)).toBe(-9);
    expect(evaluateExpression('2^2^3', 0)).toBe(256);
  });

  it('支持隐式乘法与嵌套括号', () => {
    expect(evaluateExpression('2x', 4)).toBe(8);
    close(evaluateExpression('2pi', 0), Math.PI * 2);
    expect(evaluateExpression('(x+1)(x-1)', 4)).toBe(15);
    expect(evaluateExpression('2sin(pi/2)', 0)).toBe(2);
    expect(evaluateExpression('((x + 1) * (x - 1)) / 2', 3)).toBe(4);
  });

  it('支持全部约定函数与常量', () => {
    expect(FUNCTION_NAMES).toEqual(
      expect.arrayContaining([
        'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'sqrt', 'abs', 'ln', 'log', 'exp', 'floor', 'ceil',
      ]),
    );
    expect(CONSTANT_NAMES).toEqual(expect.arrayContaining(['pi', 'e']));
    close(evaluateExpression('sin(pi/2)', 0), 1);
    close(evaluateExpression('cos(0)', 0), 1);
    close(evaluateExpression('tan(pi/4)', 0), 1);
    close(evaluateExpression('asin(1)', 0), Math.PI / 2);
    close(evaluateExpression('acos(1)', 0), 0);
    close(evaluateExpression('atan(1)', 0), Math.PI / 4);
    expect(evaluateExpression('sqrt(81)', 0)).toBe(9);
    expect(evaluateExpression('abs(-3.5)', 0)).toBe(3.5);
    close(evaluateExpression('ln(e)', 0), 1);
    close(evaluateExpression('log(100)', 0), 2);
    close(evaluateExpression('exp(1)', 0), Math.E);
    expect(evaluateExpression('floor(2.9)', 0)).toBe(2);
    expect(evaluateExpression('ceil(2.1)', 0)).toBe(3);
    close(evaluateExpression('sin(x)^2 + cos(x)^2', 1.234), 1);
    close(evaluateExpression('ln(exp(x))', 2.5), 2.5);
    close(evaluateExpression('SIN(PI / 2)', 0), 1);
  });

  it('域名外运算返回 NaN 或 Infinity 而不是崩溃', () => {
    expect(Number.isNaN(evaluateExpression('sqrt(-1)', 0))).toBe(true);
    expect(Number.isNaN(evaluateExpression('ln(-1)', 0))).toBe(true);
    expect(Number.isNaN(evaluateExpression('asin(2)', 0))).toBe(true);
    expect(evaluateExpression('1/0', 0)).toBe(Infinity);
  });

  it('compileExpression 是 parseExpression 的语义化别名', () => {
    const fn = parseExpression('x^2 - 1');
    const alias = compileExpression('x^2 - 1');
    expect(fn(3)).toBe(8);
    expect(alias(-3)).toBe(8);
    expect(typeof fn).toBe('function');
  });

  it('非法语法与未知标识符一律抛出 ExpressionError', () => {
    const bad = [
      '',
      '   ',
      '1 +',
      '* 2',
      '(1 + 2',
      '1 + 2)',
      'sin(',
      'sin()',
      'sin',
      'foo(x)',
      'x + y',
      '2 ** 3',
      '1 @ 2',
      '()',
      '2(3',
    ];
    for (const source of bad) {
      expect(() => parseExpression(source), source).toThrow(ExpressionError);
    }
    try {
      parseExpression('1 + )');
      throw new Error('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(ExpressionError);
      expect((error as ExpressionError).position).toBe(4);
    }
  });

  it('不会执行注入字符串', () => {
    expect(() => parseExpression('alert(1)')).toThrow(/未知变量或函数/);
    expect(() => parseExpression('process.exit(1)')).toThrow(ExpressionError);
    expect(() => parseExpression('this.constructor')).toThrow(ExpressionError);
  });
});
