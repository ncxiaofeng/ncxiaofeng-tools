import { describe, expect, it } from 'vitest';
import {
  MAX_MATRIX_SIZE,
  addMatrices,
  createMatrix,
  determinant,
  identityMatrix,
  inverseMatrix,
  multiplyMatrices,
  rankMatrix,
  resizeMatrix,
  scaleMatrix,
  subtractMatrices,
  traceMatrix,
  transposeMatrix,
  type Matrix,
} from './matrix';

const closeMatrix = (actual: Matrix, expected: Matrix, digits = 9) => {
  expect(actual).toHaveLength(expected.length);
  expected.forEach((row, rowIndex) => {
    row.forEach((value, columnIndex) => {
      expect(actual[rowIndex]![columnIndex]).toBeCloseTo(value, digits);
    });
  });
};

describe('matrix-calc 基础运算', () => {
  const a: Matrix = [
    [1, 2],
    [3, 4],
  ];
  const b: Matrix = [
    [5, 6],
    [7, 8],
  ];

  it('支持加减与数乘，并限制 1×1–6×6', () => {
    expect(addMatrices(a, b)).toEqual([
      [6, 8],
      [10, 12],
    ]);
    expect(subtractMatrices(b, a)).toEqual([
      [4, 4],
      [4, 4],
    ]);
    expect(scaleMatrix(a, -2)).toEqual([
      [-2, -4],
      [-6, -8],
    ]);
    expect(MAX_MATRIX_SIZE).toBe(6);
    expect(createMatrix(2, 3, 1)).toEqual([
      [1, 1, 1],
      [1, 1, 1],
    ]);
    expect(() => createMatrix(0, 2)).toThrow();
    expect(() => createMatrix(7, 2)).toThrow();
    expect(() => addMatrices(a, [[1, 2, 3]])).toThrow(/尺寸必须相同/);
  });

  it('矩阵乘法支持一般尺寸并校验维度', () => {
    expect(multiplyMatrices(a, b)).toEqual([
      [19, 22],
      [43, 50],
    ]);
    const left: Matrix = [
      [1, 2, 3],
      [4, 5, 6],
    ];
    const right: Matrix = [
      [7, 8],
      [9, 10],
      [11, 12],
    ];
    expect(multiplyMatrices(left, right)).toEqual([
      [58, 64],
      [139, 154],
    ]);
    expect(multiplyMatrices(a, identityMatrix(2))).toEqual(a);
    expect(() => multiplyMatrices(left, left)).toThrow(/列数.*行数/);
  });

  it('转置保持行列互换', () => {
    expect(transposeMatrix(a)).toEqual([
      [1, 3],
      [2, 4],
    ]);
    expect(transposeMatrix([[1, 2, 3]])).toEqual([[1], [2], [3]]);
    expect(transposeMatrix(transposeMatrix(a))).toEqual(a);
  });

  it('调整矩阵尺寸时保留交集并补零', () => {
    expect(resizeMatrix(a, 3, 3)).toEqual([
      [1, 2, 0],
      [3, 4, 0],
      [0, 0, 0],
    ]);
    expect(resizeMatrix(a, 1, 1)).toEqual([[1]]);
    expect(() => resizeMatrix(a, 0, 1)).toThrow();
  });
});

describe('matrix-calc 行列式、逆矩阵、秩与迹', () => {
  it('计算 1×1 至 3×3 行列式', () => {
    expect(determinant([[7]])).toBe(7);
    expect(determinant([[1, 2], [3, 4]])).toBe(-2);
    expect(
      determinant([
        [6, 1, 1],
        [4, -2, 5],
        [2, 8, 7],
      ]),
    ).toBe(-306);
    expect(
      determinant([
        [1, 2, 3],
        [4, 5, 6],
        [7, 8, 9],
      ]),
    ).toBe(0);
    expect(() => determinant([[1, 2, 3], [4, 5, 6]])).toThrow(/方阵/);
  });

  it('高斯-若尔当求逆矩阵，满足 A * A^-1 ≈ I', () => {
    const matrix: Matrix = [
      [4, 7],
      [2, 6],
    ];
    const inverse = inverseMatrix(matrix);
    closeMatrix(inverse, [
      [0.6, -0.7],
      [-0.2, 0.4],
    ]);
    closeMatrix(multiplyMatrices(matrix, inverse), identityMatrix(2));
    closeMatrix(multiplyMatrices(inverse, matrix), identityMatrix(2));

    const three: Matrix = [
      [2, 1, -1],
      [-3, -1, 2],
      [-2, 1, 2],
    ];
    const threeInverse = inverseMatrix(three);
    closeMatrix(multiplyMatrices(three, threeInverse), identityMatrix(3));
    closeMatrix(multiplyMatrices(threeInverse, three), identityMatrix(3));
  });

  it('奇异矩阵与尺寸非法时明确报错', () => {
    expect(() =>
      inverseMatrix([
        [1, 2],
        [2, 4],
      ]),
    ).toThrow(/奇异/);
    expect(() => inverseMatrix([[0]])).toThrow(/奇异/);
    expect(() => inverseMatrix([[1, 2, 3]])).toThrow(/方阵/);
  });

  it('计算秩与迹', () => {
    expect(rankMatrix([[1, 2], [2, 4]])).toBe(1);
    expect(rankMatrix(identityMatrix(3))).toBe(3);
    expect(rankMatrix([[0, 0], [0, 0]])).toBe(0);
    expect(
      rankMatrix([
        [1, 2, 3],
        [4, 5, 6],
      ]),
    ).toBe(2);
    expect(traceMatrix([[1, 2], [3, 4]])).toBe(5);
    expect(traceMatrix(identityMatrix(4))).toBe(4);
    expect(() => traceMatrix([[1, 2, 3]])).toThrow(/方阵/);
  });
});
