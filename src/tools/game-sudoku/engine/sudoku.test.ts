import { describe, expect, it } from 'vitest';
import {
  SUDOKU_DIFFICULTY_HOLES,
  cloneSudoku,
  countSolutions,
  createEmptySudoku,
  createPuzzle,
  findHint,
  generateSolvedBoard,
  getCandidates,
  getConflicts,
  hasConflicts,
  isValidPlacement,
  isValidSolution,
  solveSudoku,
  type SudokuDifficulty,
} from './sudoku';

const boxesValid = (grid: number[][]): boolean => {
  for (let boxRow = 0; boxRow < 3; boxRow += 1) {
    for (let boxColumn = 0; boxColumn < 3; boxColumn += 1) {
      const seen = new Set<number>();
      for (let row = boxRow * 3; row < boxRow * 3 + 3; row += 1) {
        for (let column = boxColumn * 3; column < boxColumn * 3 + 3; column += 1) {
          seen.add(grid[row]![column]!);
        }
      }
      if (seen.size !== 9 || seen.has(0)) return false;
    }
  }
  return true;
};

describe('game-sudoku 终盘生成与校验', () => {
  it('回溯法生成合法终盘：每行、每列、每宫均为 1–9', () => {
    for (const seed of [0, 0.42, 0.77]) {
      const grid = generateSolvedBoard(() => seed);
      expect(isValidSolution(grid)).toBe(true);
      expect(grid).toHaveLength(9);
      for (const row of grid) {
        expect([...row].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      }
      for (let column = 0; column < 9; column += 1) {
        expect(grid.map((row) => row[column]).sort((a, b) => a - b)).toEqual([
          1, 2, 3, 4, 5, 6, 7, 8, 9,
        ]);
      }
      expect(boxesValid(grid)).toBe(true);
    }
  });

  it('终盘校验会拒绝空格、重复数字与非法尺寸', () => {
    const solved = generateSolvedBoard(() => 0.42);
    expect(isValidSolution(solved)).toBe(true);
    const withBlank = cloneSudoku(solved);
    withBlank[0]![0] = 0;
    expect(isValidSolution(withBlank)).toBe(false);
    const duplicate = cloneSudoku(solved);
    duplicate[0]![1] = duplicate[0]![0]!;
    expect(isValidSolution(duplicate)).toBe(false);
  });

  it('挖空难度正确、每局均有唯一解且题面与终盘一致', () => {
    const difficulties: SudokuDifficulty[] = ['easy', 'medium', 'hard'];
    for (const difficulty of difficulties) {
      const { puzzle, solution, holes } = createPuzzle(difficulty, () => 0.42);
      expect(isValidSolution(solution)).toBe(true);
      expect(isValidSolution(puzzle)).toBe(false);
      expect(holes).toBeGreaterThanOrEqual(SUDOKU_DIFFICULTY_HOLES[difficulty] - 2);
      expect(holes).toBe(puzzle.flat().filter((value) => value === 0).length);
      expect(countSolutions(puzzle, 2)).toBe(1);
      for (let row = 0; row < 9; row += 1) {
        for (let column = 0; column < 9; column += 1) {
          if (puzzle[row]![column] !== 0) {
            expect(puzzle[row]![column]).toBe(solution[row]![column]);
          }
        }
      }
      expect(solveSudoku(puzzle)).toEqual(solution);
    }
  });

  it('唯一解计数与无解检测', () => {
    expect(countSolutions(createEmptySudoku(), 2)).toBe(2);
    const invalid = createEmptySudoku();
    invalid[0]![0] = 5;
    invalid[0]![1] = 5;
    expect(countSolutions(invalid)).toBe(0);
    expect(solveSudoku(invalid)).toBeNull();
    const unique = createPuzzle('easy', () => 0.42).puzzle;
    expect(countSolutions(unique, 2)).toBe(1);
    expect(countSolutions(unique, 5)).toBe(1);
    expect(isValidSolution(unique)).toBe(false);
  });
});

describe('game-sudoku 冲突检测、候选数与提示', () => {
  it('实时检测行、列、宫冲突并标记所有重复格', () => {
    const grid = createEmptySudoku();
    grid[0]![0] = 1;
    grid[0]![1] = 1;
    const rowConflicts = getConflicts(grid);
    expect(rowConflicts).toEqual(
      expect.arrayContaining([
        { row: 0, column: 0 },
        { row: 0, column: 1 },
      ]),
    );
    expect(hasConflicts(grid)).toBe(true);

    const columnGrid = createEmptySudoku();
    columnGrid[0]![0] = 2;
    columnGrid[1]![0] = 2;
    expect(getConflicts(columnGrid)).toEqual(
      expect.arrayContaining([
        { row: 0, column: 0 },
        { row: 1, column: 0 },
      ]),
    );

    const boxGrid = createEmptySudoku();
    boxGrid[0]![0] = 3;
    boxGrid[1]![1] = 3;
    expect(getConflicts(boxGrid)).toEqual(
      expect.arrayContaining([
        { row: 0, column: 0 },
        { row: 1, column: 1 },
      ]),
    );

    const solved = generateSolvedBoard(() => 0.42);
    expect(getConflicts(solved)).toEqual([]);
    expect(hasConflicts(solved)).toBe(false);
  });

  it('候选数符合行列宫约束，已填格返回空数组', () => {
    const grid = createEmptySudoku();
    grid[0]![0] = 1;
    grid[0]![1] = 2;
    expect(getCandidates(grid, 0, 2)).toEqual([3, 4, 5, 6, 7, 8, 9]);
    expect(getCandidates(grid, 0, 0)).toEqual([]);
    for (const candidate of getCandidates(grid, 0, 2)) {
      expect(isValidPlacement(grid, 0, 2, candidate)).toBe(true);
    }
    expect(isValidPlacement(grid, 0, 2, 1)).toBe(false);
    expect(isValidPlacement(grid, 0, 2, 2)).toBe(false);
    expect(isValidPlacement(grid, 0, 2, 0)).toBe(true);
  });

  it('提示返回空格坐标及终盘对应数字', () => {
    const { puzzle, solution } = createPuzzle('easy', () => 0.42);
    const hint = findHint(puzzle, solution, () => 0);
    expect(hint).not.toBeNull();
    expect(puzzle[hint!.row]![hint!.column]).toBe(0);
    expect(hint!.value).toBe(solution[hint!.row]![hint!.column]);
    const solved = generateSolvedBoard(() => 0.42);
    expect(findHint(solved, solution)).toBeNull();
  });

  it('非法输入抛出明确错误', () => {
    expect(() => isValidPlacement(createEmptySudoku(), 9, 0, 1)).toThrow();
    expect(() => getCandidates(createEmptySudoku(), 0, 9)).toThrow();
    expect(() => solveSudoku([[1, 2, 3]])).toThrow(/9×9/);
    expect(isValidSolution([[1, 2, 3]])).toBe(false);
  });
});
