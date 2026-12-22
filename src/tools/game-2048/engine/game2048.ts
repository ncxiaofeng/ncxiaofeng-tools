/** 2048 纯逻辑状态机：滑动合并、随机生成、胜负判定与无移动判定。 */

export type Board = number[][];
export type Direction = 'left' | 'right' | 'up' | 'down';
export type RandomSource = () => number;

export const BOARD_SIZE = 4;
export const WINNING_TILE = 2048;

export interface MoveResult {
  board: Board;
  moved: boolean;
  scoreGained: number;
}

export function createEmptyBoard(): Board {
  return Array.from({ length: BOARD_SIZE }, () => Array.from({ length: BOARD_SIZE }, () => 0));
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => [...row]);
}

export function validateBoard(board: Board): void {
  if (!Array.isArray(board) || board.length !== BOARD_SIZE) {
    throw new Error('2048 棋盘必须是 4×4');
  }
  for (const row of board) {
    if (!Array.isArray(row) || row.length !== BOARD_SIZE) {
      throw new Error('2048 棋盘必须是 4×4');
    }
    for (const value of row) {
      if (!Number.isInteger(value) || value < 0) {
        throw new Error('2048 棋盘格只能是非负整数');
      }
    }
  }
}

function slideLeft(row: readonly number[]): { row: number[]; score: number; moved: boolean } {
  const compact = row.filter((value) => value !== 0);
  const merged: number[] = [];
  let score = 0;
  for (let index = 0; index < compact.length; index += 1) {
    const current = compact[index]!;
    const next = compact[index + 1];
    if (next !== undefined && next === current) {
      const combined = current * 2;
      merged.push(combined);
      score += combined;
      index += 1;
    } else {
      merged.push(current);
    }
  }
  while (merged.length < BOARD_SIZE) merged.push(0);
  return {
    row: merged,
    score,
    moved: merged.some((value, index) => value !== row[index]),
  };
}

/** 单行向左滑动并合并；[2,2,2,2] → [4,4,0,0]（每个方块单步只合并一次）。 */
export function slideRowLeft(row: readonly number[]): { row: number[]; score: number; moved: boolean } {
  if (row.length !== BOARD_SIZE) throw new Error('2048 行长度必须为 4');
  return slideLeft(row);
}

export function moveBoard(board: Board, direction: Direction): MoveResult {
  validateBoard(board);
  const next = createEmptyBoard();
  let scoreGained = 0;
  let moved = false;

  if (direction === 'left' || direction === 'right') {
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      const source = board[row]!;
      const reversed = direction === 'right' ? [...source].reverse() : source;
      const result = slideLeft(reversed);
      const target = direction === 'right' ? [...result.row].reverse() : result.row;
      next[row] = target;
      scoreGained += result.score;
      moved = moved || result.moved;
    }
  } else {
    for (let column = 0; column < BOARD_SIZE; column += 1) {
      const source = board.map((row) => row[column]!);
      const reversed = direction === 'down' ? [...source].reverse() : source;
      const result = slideLeft(reversed);
      const target = direction === 'down' ? [...result.row].reverse() : result.row;
      for (let row = 0; row < BOARD_SIZE; row += 1) next[row]![column] = target[row]!;
      scoreGained += result.score;
      moved = moved || result.moved;
    }
  }
  return { board: next, moved, scoreGained };
}

/** 在随机空位生成 2（90%）或 4（10%）；随机源可注入以便单测。 */
export function addRandomTile(
  board: Board,
  rng: RandomSource = Math.random,
): { board: Board; spawned: { row: number; column: number; value: number } | null } {
  validateBoard(board);
  const empties: { row: number; column: number }[] = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let column = 0; column < BOARD_SIZE; column += 1) {
      if (board[row]![column] === 0) empties.push({ row, column });
    }
  }
  if (empties.length === 0) return { board: cloneBoard(board), spawned: null };
  const index = Math.min(empties.length - 1, Math.floor(rng() * empties.length));
  const cell = empties[Math.max(0, index)]!;
  const value = rng() < 0.9 ? 2 : 4;
  const next = cloneBoard(board);
  next[cell.row]![cell.column] = value;
  return { board: next, spawned: { ...cell, value } };
}

export function createInitialBoard(rng: RandomSource = Math.random): Board {
  const first = addRandomTile(createEmptyBoard(), rng);
  const second = addRandomTile(first.board, rng);
  return second.board;
}

export function emptyCells(board: Board): { row: number; column: number }[] {
  validateBoard(board);
  const cells: { row: number; column: number }[] = [];
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let column = 0; column < BOARD_SIZE; column += 1) {
      if (board[row]![column] === 0) cells.push({ row, column });
    }
  }
  return cells;
}

/** 是否还存在任一合法移动（空位或相邻同值）。 */
export function canMove(board: Board): boolean {
  validateBoard(board);
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let column = 0; column < BOARD_SIZE; column += 1) {
      const value = board[row]![column]!;
      if (value === 0) return true;
      if (column + 1 < BOARD_SIZE && board[row]![column + 1] === value) return true;
      if (row + 1 < BOARD_SIZE && board[row + 1]![column] === value) return true;
    }
  }
  return false;
}

export function isGameOver(board: Board): boolean {
  return !canMove(board);
}

export function hasWon(board: Board): boolean {
  validateBoard(board);
  return board.some((row) => row.some((value) => value >= WINNING_TILE));
}

export function maxTile(board: Board): number {
  validateBoard(board);
  return board.reduce((max, row) => Math.max(max, ...row), 0);
}
