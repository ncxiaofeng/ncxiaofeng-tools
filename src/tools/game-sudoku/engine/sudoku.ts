/**
 * 数独纯逻辑引擎：回溯法终盘生成、挖空、唯一解校验、候选数、冲突检测与提示。
 * 采用位掩码 + 最少候选优先搜索，生成与唯一解检查均在本地毫秒级完成。
 */

export type SudokuGrid = number[][];
export type SudokuDifficulty = 'easy' | 'medium' | 'hard';
export type RandomSource = () => number;

export const SUDOKU_SIZE = 9;
export const SUDOKU_DIFFICULTY_HOLES: Readonly<Record<SudokuDifficulty, number>> = {
  easy: 38,
  medium: 46,
  hard: 52,
};

export const SUDOKU_DIFFICULTY_LABEL: Readonly<Record<SudokuDifficulty, string>> = {
  easy: '简单',
  medium: '中等',
  hard: '困难',
};

const FULL_MASK = 0x1ff;
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const;

export interface CreatedPuzzle {
  puzzle: SudokuGrid;
  solution: SudokuGrid;
  difficulty: SudokuDifficulty;
  holes: number;
}

export interface Hint {
  row: number;
  column: number;
  value: number;
}

export interface CellConflict {
  row: number;
  column: number;
}

export function validateSudokuGrid(grid: SudokuGrid): void {
  if (!Array.isArray(grid) || grid.length !== SUDOKU_SIZE) {
    throw new Error('数独棋盘必须是 9×9');
  }
  for (const row of grid) {
    if (!Array.isArray(row) || row.length !== SUDOKU_SIZE) {
      throw new Error('数独棋盘必须是 9×9');
    }
    for (const value of row) {
      if (!Number.isInteger(value) || value < 0 || value > 9) {
        throw new Error('数独棋盘格只能是 0–9 的整数（0 表示空格）');
      }
    }
  }
}

export function createEmptySudoku(): SudokuGrid {
  return Array.from({ length: SUDOKU_SIZE }, () => Array.from({ length: SUDOKU_SIZE }, () => 0));
}

export function cloneSudoku(grid: SudokuGrid): SudokuGrid {
  validateSudokuGrid(grid);
  return grid.map((row) => [...row]);
}

interface Masks {
  rows: number[];
  columns: number[];
  boxes: number[];
}

function buildMasks(grid: SudokuGrid): Masks | null {
  const rows = Array.from({ length: SUDOKU_SIZE }, () => 0);
  const columns = Array.from({ length: SUDOKU_SIZE }, () => 0);
  const boxes = Array.from({ length: SUDOKU_SIZE }, () => 0);
  for (let row = 0; row < SUDOKU_SIZE; row += 1) {
    for (let column = 0; column < SUDOKU_SIZE; column += 1) {
      const value = grid[row]![column]!;
      if (value === 0) continue;
      const bit = 1 << (value - 1);
      const box = Math.floor(row / 3) * 3 + Math.floor(column / 3);
      if ((rows[row]! & bit) !== 0 || (columns[column]! & bit) !== 0 || (boxes[box]! & bit) !== 0) {
        return null;
      }
      rows[row] = rows[row]! | bit;
      columns[column] = columns[column]! | bit;
      boxes[box] = boxes[box]! | bit;
    }
  }
  return { rows, columns, boxes };
}

function bitCount(value: number): number {
  let count = 0;
  let remaining = value;
  while (remaining !== 0) {
    remaining &= remaining - 1;
    count += 1;
  }
  return count;
}

function shuffle<T>(items: T[], rng: RandomSource): void {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.min(index, Math.floor(rng() * (index + 1)));
    const temp = items[index]!;
    items[index] = items[swapIndex]!;
    items[swapIndex] = temp;
  }
}

interface SearchContext {
  solutions: SudokuGrid[];
  limit: number;
  rng?: RandomSource;
}

function search(grid: SudokuGrid, masks: Masks, context: SearchContext): void {
  if (context.solutions.length >= context.limit) return;
  let bestRow = -1;
  let bestColumn = -1;
  let bestMask = 0;
  let bestCount = 10;
  for (let row = 0; row < SUDOKU_SIZE; row += 1) {
    for (let column = 0; column < SUDOKU_SIZE; column += 1) {
      if (grid[row]![column] !== 0) continue;
      const box = Math.floor(row / 3) * 3 + Math.floor(column / 3);
      const available = FULL_MASK & ~(masks.rows[row]! | masks.columns[column]! | masks.boxes[box]!);
      const count = bitCount(available);
      if (count < bestCount) {
        bestCount = count;
        bestRow = row;
        bestColumn = column;
        bestMask = available;
        if (count === 0) break;
      }
    }
    if (bestCount === 0) break;
  }
  if (bestRow === -1) {
    context.solutions.push(grid.map((row) => [...row]));
    return;
  }
  if (bestMask === 0) return;

  const candidates = DIGITS.filter((digit) => (bestMask & (1 << (digit - 1))) !== 0);
  if (context.rng) shuffle(candidates, context.rng);
  const box = Math.floor(bestRow / 3) * 3 + Math.floor(bestColumn / 3);
  for (const digit of candidates) {
    const bit = 1 << (digit - 1);
    grid[bestRow]![bestColumn] = digit;
    masks.rows[bestRow] = masks.rows[bestRow]! | bit;
    masks.columns[bestColumn] = masks.columns[bestColumn]! | bit;
    masks.boxes[box] = masks.boxes[box]! | bit;
    search(grid, masks, context);
    grid[bestRow]![bestColumn] = 0;
    masks.rows[bestRow] = masks.rows[bestRow]! & ~bit;
    masks.columns[bestColumn] = masks.columns[bestColumn]! & ~bit;
    masks.boxes[box] = masks.boxes[box]! & ~bit;
    if (context.solutions.length >= context.limit) return;
  }
}

/** 求解数独；无解返回 null。可选随机源用于随机终盘生成。 */
export function solveSudoku(grid: SudokuGrid, rng?: RandomSource): SudokuGrid | null {
  validateSudokuGrid(grid);
  const masks = buildMasks(grid);
  if (!masks) return null;
  const work = grid.map((row) => [...row]);
  const context: SearchContext = { solutions: [], limit: 1, rng };
  search(work, masks, context);
  return context.solutions[0] ?? null;
}

/** 统计解的个数（最多 count 个，默认 2 用于唯一解判定）。 */
export function countSolutions(grid: SudokuGrid, limit = 2): number {
  validateSudokuGrid(grid);
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('解的数量上限必须为正整数');
  const masks = buildMasks(grid);
  if (!masks) return 0;
  const context: SearchContext = { solutions: [], limit };
  search(
    grid.map((row) => [...row]),
    masks,
    context,
  );
  return context.solutions.length;
}

export function isValidSolution(grid: SudokuGrid): boolean {
  try {
    validateSudokuGrid(grid);
  } catch {
    return false;
  }
  if (buildMasks(grid) === null) return false;
  for (const row of grid) for (const value of row) if (value === 0) return false;
  return true;
}

export function isValidPlacement(
  grid: SudokuGrid,
  row: number,
  column: number,
  value: number,
): boolean {
  validateSudokuGrid(grid);
  if (!Number.isInteger(row) || row < 0 || row >= SUDOKU_SIZE) throw new RangeError('行号越界');
  if (!Number.isInteger(column) || column < 0 || column >= SUDOKU_SIZE) throw new RangeError('列号越界');
  if (!Number.isInteger(value) || value < 0 || value > 9) throw new RangeError('数字必须在 0–9 之间');
  if (value === 0) return true;
  const boxRow = Math.floor(row / 3) * 3;
  const boxColumn = Math.floor(column / 3) * 3;
  for (let index = 0; index < SUDOKU_SIZE; index += 1) {
    if (index !== column && grid[row]![index] === value) return false;
    if (index !== row && grid[index]![column] === value) return false;
  }
  for (let r = boxRow; r < boxRow + 3; r += 1) {
    for (let c = boxColumn; c < boxColumn + 3; c += 1) {
      if ((r !== row || c !== column) && grid[r]![c] === value) return false;
    }
  }
  return true;
}

/** 返回当前盘面中所有存在行列宫冲突的格子坐标（重复数字全部标记）。 */
export function getConflicts(grid: SudokuGrid): CellConflict[] {
  validateSudokuGrid(grid);
  const conflicted = new Set<string>();
  const markUnit = (cells: readonly { row: number; column: number }[]) => {
    const positions = new Map<number, { row: number; column: number }[]>();
    for (const cell of cells) {
      const value = grid[cell.row]![cell.column]!;
      if (value === 0) continue;
      const list = positions.get(value) ?? [];
      list.push(cell);
      positions.set(value, list);
    }
    for (const list of positions.values()) {
      if (list.length > 1) {
        for (const cell of list) conflicted.add(`${cell.row}-${cell.column}`);
      }
    }
  };
  for (let index = 0; index < SUDOKU_SIZE; index += 1) {
    markUnit(Array.from({ length: SUDOKU_SIZE }, (_, column) => ({ row: index, column })));
    markUnit(Array.from({ length: SUDOKU_SIZE }, (_, row) => ({ row, column: index })));
    const boxRow = Math.floor(index / 3) * 3;
    const boxColumn = (index % 3) * 3;
    const cells: { row: number; column: number }[] = [];
    for (let row = boxRow; row < boxRow + 3; row += 1) {
      for (let column = boxColumn; column < boxColumn + 3; column += 1) cells.push({ row, column });
    }
    markUnit(cells);
  }
  return [...conflicted].map((key) => {
    const [row, column] = key.split('-').map(Number);
    return { row: row!, column: column! };
  });
}

export function hasConflicts(grid: SudokuGrid): boolean {
  return getConflicts(grid).length > 0;
}

/** 基于当前盘面计算某空格的候选数。 */
export function getCandidates(grid: SudokuGrid, row: number, column: number): number[] {
  validateSudokuGrid(grid);
  if (!Number.isInteger(row) || row < 0 || row >= SUDOKU_SIZE) throw new RangeError('行号越界');
  if (!Number.isInteger(column) || column < 0 || column >= SUDOKU_SIZE) throw new RangeError('列号越界');
  if (grid[row]![column] !== 0) return [];
  return DIGITS.filter((value) => isValidPlacement(grid, row, column, value));
}

/** 随机生成一个合法终盘（回溯法 + 随机候选顺序）。 */
export function generateSolvedBoard(rng: RandomSource = Math.random): SudokuGrid {
  const empty = createEmptySudoku();
  const solution = solveSudoku(empty, rng);
  if (!solution) throw new Error('数独终盘生成失败');
  return solution;
}

/** 从合法终盘随机挖空，并对每个挖空执行唯一解校验。 */
export function createPuzzle(
  difficulty: SudokuDifficulty = 'easy',
  rng: RandomSource = Math.random,
): CreatedPuzzle {
  const targetHoles = SUDOKU_DIFFICULTY_HOLES[difficulty];
  if (targetHoles === undefined) throw new Error(`未知难度：${difficulty}`);
  const solution = generateSolvedBoard(rng);
  const puzzle = solution.map((row) => [...row]);
  const positions = Array.from({ length: SUDOKU_SIZE * SUDOKU_SIZE }, (_, index) => index);
  shuffle(positions, rng);
  let holes = 0;
  for (const position of positions) {
    if (holes >= targetHoles) break;
    const row = Math.floor(position / SUDOKU_SIZE);
    const column = position % SUDOKU_SIZE;
    const previous = puzzle[row]![column]!;
    if (previous === 0) continue;
    puzzle[row]![column] = 0;
    if (countSolutions(puzzle, 2) === 1) {
      holes += 1;
    } else {
      puzzle[row]![column] = previous;
    }
  }
  return { puzzle, solution, difficulty, holes };
}

/** 从答案中取一个空格的正确数字作为提示（优先随机选一个空格）。 */
export function findHint(
  grid: SudokuGrid,
  solution: SudokuGrid,
  rng: RandomSource = Math.random,
): Hint | null {
  validateSudokuGrid(grid);
  validateSudokuGrid(solution);
  if (!isValidSolution(solution)) throw new Error('提示答案不是合法数独终盘');
  const empties: { row: number; column: number }[] = [];
  for (let row = 0; row < SUDOKU_SIZE; row += 1) {
    for (let column = 0; column < SUDOKU_SIZE; column += 1) {
      if (grid[row]![column] === 0) empties.push({ row, column });
    }
  }
  if (empties.length === 0) return null;
  const index = Math.min(empties.length - 1, Math.max(0, Math.floor(rng() * empties.length)));
  const cell = empties[index]!;
  return { row: cell.row, column: cell.column, value: solution[cell.row]![cell.column]! };
}

export const generateSudoku = generateSolvedBoard;
export const generatePuzzle = createPuzzle;
export const findConflicts = getConflicts;
