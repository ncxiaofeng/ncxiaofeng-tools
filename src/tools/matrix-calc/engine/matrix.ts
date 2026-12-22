/**
 * 线性代数矩阵引擎：加减、数乘、乘法、转置、行列式、逆矩阵、秩与迹。
 * 全部为纯数字运算，支持 1×1～6×6 矩阵，不使用第三方库。
 */

export type Matrix = number[][];

export const MAX_MATRIX_SIZE = 6;
export const MATRIX_EPSILON = 1e-10;

function assertFiniteNumber(value: number, label: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${label} 必须是有限数字`);
  }
}

/** 校验矩阵结构、尺寸与数值；所有公开运算入口都会调用。 */
export function validateMatrix(matrix: Matrix, label = '矩阵'): void {
  if (!Array.isArray(matrix) || matrix.length === 0) {
    throw new Error(`${label}不能为空`);
  }
  if (matrix.length > MAX_MATRIX_SIZE) {
    throw new Error(`${label}行数不能超过 ${MAX_MATRIX_SIZE}`);
  }
  const columns = matrix[0]?.length ?? 0;
  if (!Number.isInteger(columns) || columns < 1 || columns > MAX_MATRIX_SIZE) {
    throw new Error(`${label}列数必须在 1–${MAX_MATRIX_SIZE} 之间`);
  }
  for (let row = 0; row < matrix.length; row += 1) {
    const line = matrix[row]!;
    if (!Array.isArray(line) || line.length !== columns) {
      throw new Error(`${label}每一行必须具有相同的列数`);
    }
    for (let column = 0; column < columns; column += 1) {
      assertFiniteNumber(line[column]!, `${label}第 ${row + 1} 行第 ${column + 1} 列`);
    }
  }
}

export function assertSquare(matrix: Matrix, label = '矩阵'): void {
  validateMatrix(matrix, label);
  if (matrix.length !== matrix[0]!.length) {
    throw new Error(`${label}必须是方阵`);
  }
}

export function createMatrix(rows: number, columns: number, fill = 0): Matrix {
  if (!Number.isInteger(rows) || rows < 1 || rows > MAX_MATRIX_SIZE) {
    throw new Error(`行数必须在 1–${MAX_MATRIX_SIZE} 之间`);
  }
  if (!Number.isInteger(columns) || columns < 1 || columns > MAX_MATRIX_SIZE) {
    throw new Error(`列数必须在 1–${MAX_MATRIX_SIZE} 之间`);
  }
  return Array.from({ length: rows }, () => Array.from({ length: columns }, () => fill));
}

export function canResizeMatrix(matrix: Matrix, rows: number, columns: number): boolean {
  return (
    Number.isInteger(rows) &&
    Number.isInteger(columns) &&
    rows >= 1 &&
    rows <= MAX_MATRIX_SIZE &&
    columns >= 1 &&
    columns <= MAX_MATRIX_SIZE &&
    matrix.length === rows &&
    (matrix[0]?.length ?? 0) === columns
  );
}

export function cloneMatrix(matrix: Matrix): Matrix {
  validateMatrix(matrix);
  return matrix.map((row) => [...row]);
}

/** 调整矩阵尺寸；保留交集部分，新增单元格补 fill。 */
export function resizeMatrix(matrix: Matrix, rows: number, columns: number, fill = 0): Matrix {
  if (!Number.isInteger(rows) || rows < 1 || rows > MAX_MATRIX_SIZE) {
    throw new Error(`行数必须在 1–${MAX_MATRIX_SIZE} 之间`);
  }
  if (!Number.isInteger(columns) || columns < 1 || columns > MAX_MATRIX_SIZE) {
    throw new Error(`列数必须在 1–${MAX_MATRIX_SIZE} 之间`);
  }
  validateMatrix(matrix);
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) => matrix[row]?.[column] ?? fill),
  );
}

export function identityMatrix(size: number): Matrix {
  if (!Number.isInteger(size) || size < 1 || size > MAX_MATRIX_SIZE) {
    throw new Error(`矩阵维度必须在 1–${MAX_MATRIX_SIZE} 之间`);
  }
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, column) => (row === column ? 1 : 0)),
  );
}

export function addMatrices(left: Matrix, right: Matrix): Matrix {
  validateMatrix(left, '矩阵 A');
  validateMatrix(right, '矩阵 B');
  if (left.length !== right.length || left[0]!.length !== right[0]!.length) {
    throw new Error('矩阵 A 与矩阵 B 的尺寸必须相同');
  }
  return left.map((row, rowIndex) => row.map((value, columnIndex) => value + right[rowIndex]![columnIndex]!));
}

export function subtractMatrices(left: Matrix, right: Matrix): Matrix {
  validateMatrix(left, '矩阵 A');
  validateMatrix(right, '矩阵 B');
  if (left.length !== right.length || left[0]!.length !== right[0]!.length) {
    throw new Error('矩阵 A 与矩阵 B 的尺寸必须相同');
  }
  return left.map((row, rowIndex) => row.map((value, columnIndex) => value - right[rowIndex]![columnIndex]!));
}

export function scaleMatrix(matrix: Matrix, scalar: number): Matrix {
  validateMatrix(matrix);
  assertFiniteNumber(scalar, '数乘系数');
  return matrix.map((row) => row.map((value) => value * scalar));
}

export function multiplyMatrices(left: Matrix, right: Matrix): Matrix {
  validateMatrix(left, '矩阵 A');
  validateMatrix(right, '矩阵 B');
  const rows = left.length;
  const inner = left[0]!.length;
  const columns = right[0]!.length;
  if (inner !== right.length) {
    throw new Error(`矩阵乘法要求 A 的列数 (${inner}) 等于 B 的行数 (${right.length})`);
  }
  const result = createMatrix(rows, columns);
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      let sum = 0;
      for (let k = 0; k < inner; k += 1) {
        sum += left[row]![k]! * right[k]![column]!;
      }
      result[row]![column] = sum;
    }
  }
  return result;
}

export function transposeMatrix(matrix: Matrix): Matrix {
  validateMatrix(matrix);
  const rows = matrix.length;
  const columns = matrix[0]!.length;
  return Array.from({ length: columns }, (_, column) =>
    Array.from({ length: rows }, (_, row) => matrix[row]![column]!),
  );
}

/** 行列式：高斯消元 + 部分选主元；1×1 直接返回唯一元素。 */
export function determinant(matrix: Matrix): number {
  assertSquare(matrix);
  const size = matrix.length;
  if (size === 1) return matrix[0]![0]!;
  const work = matrix.map((row) => [...row]);
  let sign = 1;
  let result = 1;
  for (let column = 0; column < size; column += 1) {
    let pivotRow = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(work[row]![column]!) > Math.abs(work[pivotRow]![column]!)) pivotRow = row;
    }
    const pivot = work[pivotRow]![column]!;
    if (Math.abs(pivot) < MATRIX_EPSILON) return 0;
    if (pivotRow !== column) {
      [work[pivotRow], work[column]] = [work[column]!, work[pivotRow]!];
      sign *= -1;
    }
    result *= work[column]![column]!;
    for (let row = column + 1; row < size; row += 1) {
      const factor = work[row]![column]! / work[column]![column]!;
      if (factor === 0) continue;
      for (let k = column; k < size; k += 1) {
        work[row]![k] = work[row]![k]! - factor * work[column]![k]!;
      }
    }
  }
  result *= sign;
  return Math.abs(result) < MATRIX_EPSILON ? 0 : result;
}

/** 高斯-若尔当消元求逆矩阵；奇异矩阵抛出明确错误。 */
export function inverseMatrix(matrix: Matrix): Matrix {
  assertSquare(matrix);
  const size = matrix.length;
  if (Math.abs(determinant(matrix)) < MATRIX_EPSILON) {
    throw new Error('矩阵奇异，不存在逆矩阵');
  }
  const work = matrix.map((row) => [...row]);
  const inverse = identityMatrix(size);
  for (let column = 0; column < size; column += 1) {
    let pivotRow = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(work[row]![column]!) > Math.abs(work[pivotRow]![column]!)) pivotRow = row;
    }
    const pivot = work[pivotRow]![column]!;
    if (Math.abs(pivot) < MATRIX_EPSILON) {
      throw new Error('矩阵奇异，不存在逆矩阵');
    }
    if (pivotRow !== column) {
      [work[pivotRow], work[column]] = [work[column]!, work[pivotRow]!];
      [inverse[pivotRow], inverse[column]] = [inverse[column]!, inverse[pivotRow]!];
    }
    const divisor = work[column]![column]!;
    for (let k = 0; k < size; k += 1) {
      work[column]![k] = work[column]![k]! / divisor;
      inverse[column]![k] = inverse[column]![k]! / divisor;
    }
    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = work[row]![column]!;
      if (factor === 0) continue;
      for (let k = 0; k < size; k += 1) {
        work[row]![k] = work[row]![k]! - factor * work[column]![k]!;
        inverse[row]![k] = inverse[row]![k]! - factor * inverse[column]![k]!;
      }
    }
  }
  return inverse.map((row) => row.map((value) => (Math.abs(value) < 1e-12 ? 0 : value)));
}

/** 矩阵的秩：初等行变换化为阶梯形后非零行数。 */
export function rankMatrix(matrix: Matrix): number {
  validateMatrix(matrix);
  const work = matrix.map((row) => [...row]);
  const rows = work.length;
  const columns = work[0]!.length;
  let rank = 0;
  let maxAbs = 0;
  for (const row of work) for (const value of row) maxAbs = Math.max(maxAbs, Math.abs(value));
  const tolerance = Math.max(1, maxAbs) * 1e-10;
  for (let column = 0; column < columns && rank < rows; column += 1) {
    let pivotRow = rank;
    for (let row = rank + 1; row < rows; row += 1) {
      if (Math.abs(work[row]![column]!) > Math.abs(work[pivotRow]![column]!)) pivotRow = row;
    }
    if (Math.abs(work[pivotRow]![column]!) <= tolerance) continue;
    if (pivotRow !== rank) {
      [work[pivotRow], work[rank]] = [work[rank]!, work[pivotRow]!];
    }
    for (let row = rank + 1; row < rows; row += 1) {
      const factor = work[row]![column]! / work[rank]![column]!;
      if (factor === 0) continue;
      for (let k = column; k < columns; k += 1) {
        work[row]![k] = work[row]![k]! - factor * work[rank]![k]!;
      }
    }
    rank += 1;
  }
  return rank;
}

/** 矩阵的迹（对角线元素之和），仅适用于方阵。 */
export function traceMatrix(matrix: Matrix): number {
  assertSquare(matrix);
  return matrix.reduce((sum, row, index) => sum + row[index]!, 0);
}
