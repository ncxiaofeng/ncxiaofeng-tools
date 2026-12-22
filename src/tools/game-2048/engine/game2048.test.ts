import { describe, expect, it } from 'vitest';
import {
  BOARD_SIZE,
  WINNING_TILE,
  addRandomTile,
  canMove,
  cloneBoard,
  createEmptyBoard,
  createInitialBoard,
  emptyCells,
  hasWon,
  isGameOver,
  maxTile,
  moveBoard,
  slideRowLeft,
  type Board,
} from './game2048';

const boardOf = (rows: number[][]): Board => rows.map((row) => [...row]);

describe('game-2048 滑动合并规则', () => {
  it('[2,2,2,2] → [4,4,0,0]，单步每个方块只合并一次', () => {
    expect(slideRowLeft([2, 2, 2, 2])).toEqual({ row: [4, 4, 0, 0], score: 8, moved: true });
    expect(slideRowLeft([4, 4, 4, 0])).toEqual({ row: [8, 4, 0, 0], score: 8, moved: true });
    expect(slideRowLeft([2, 2, 4, 4])).toEqual({ row: [4, 8, 0, 0], score: 12, moved: true });
    expect(slideRowLeft([2, 0, 2, 0])).toEqual({ row: [4, 0, 0, 0], score: 4, moved: true });
    expect(slideRowLeft([0, 0, 0, 0])).toEqual({ row: [0, 0, 0, 0], score: 0, moved: false });
    expect(slideRowLeft([2, 4, 8, 16])).toEqual({ row: [2, 4, 8, 16], score: 0, moved: false });
    expect(slideRowLeft([8, 8, 16, 16])).toEqual({ row: [16, 32, 0, 0], score: 48, moved: true });
  });

  it('四向移动正确处理反向与纵向', () => {
    const board = boardOf([
      [2, 2, 2, 2],
      [2, 0, 2, 0],
      [4, 4, 4, 0],
      [0, 2, 0, 2],
    ]);
    const left = moveBoard(board, 'left');
    expect(left.moved).toBe(true);
    expect(left.board.map((row) => row.slice())).toEqual([
      [4, 4, 0, 0],
      [4, 0, 0, 0],
      [8, 4, 0, 0],
      [4, 0, 0, 0],
    ]);
    expect(left.scoreGained).toBe(8 + 4 + 8 + 4);

    const right = moveBoard(board, 'right');
    expect(right.board[0]).toEqual([0, 0, 4, 4]);
    expect(right.board[1]).toEqual([0, 0, 0, 4]);
    expect(right.board[2]).toEqual([0, 0, 4, 8]);
    expect(right.board[3]).toEqual([0, 0, 0, 4]);

    const up = moveBoard(board, 'up');
    expect(up.board).toEqual([
      [4, 2, 4, 4],
      [4, 4, 4, 0],
      [0, 2, 0, 0],
      [0, 0, 0, 0],
    ]);
    const down = moveBoard(board, 'down');
    expect(down.board).toEqual([
      [0, 0, 0, 0],
      [0, 2, 0, 0],
      [4, 4, 4, 0],
      [4, 2, 4, 4],
    ]);
  });

  it('无移动判定与胜负判定', () => {
    expect(canMove(createEmptyBoard())).toBe(true);
    const fullNoMerge = boardOf([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [4, 2, 4, 2],
    ]);
    expect(canMove(fullNoMerge)).toBe(false);
    expect(isGameOver(fullNoMerge)).toBe(true);
    expect(moveBoard(fullNoMerge, 'left').moved).toBe(false);
    expect(moveBoard(fullNoMerge, 'up').moved).toBe(false);

    const withZero = cloneBoard(fullNoMerge);
    withZero[0]![0] = 0;
    expect(canMove(withZero)).toBe(true);

    const withMerge = cloneBoard(fullNoMerge);
    withMerge[0] = [2, 2, 4, 2];
    expect(canMove(withMerge)).toBe(true);
    expect(hasWon(fullNoMerge)).toBe(false);
    const won = cloneBoard(fullNoMerge);
    won[3]![3] = WINNING_TILE;
    expect(hasWon(won)).toBe(true);
    expect(maxTile(won)).toBe(2048);
  });

  it('随机生成只落在空位，并支持确定性随机源', () => {
    const board = createEmptyBoard();
    board[0]![0] = 2;
    const first = addRandomTile(board, () => 0);
    expect(first.spawned).toEqual({ row: 0, column: 1, value: 2 });
    expect(emptyCells(first.board)).toHaveLength(14);
    expect(board[0]![1]).toBe(0);
    expect(emptyCells(board)).toHaveLength(15);

    const full = boardOf([
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [4, 2, 4, 2],
    ]);
    const noSpace = addRandomTile(full, () => 0);
    expect(noSpace.spawned).toBeNull();
    expect(noSpace.board).toEqual(full);

    const initial = createInitialBoard(() => 0);
    expect(initial.flat().filter((value) => value !== 0)).toHaveLength(2);
    expect(initial).toHaveLength(BOARD_SIZE);
  });

  it('非法棋盘输入抛出明确错误', () => {
    expect(() => moveBoard([[1, 2, 3]], 'left')).toThrow(/4×4/);
    expect(() => moveBoard([[1, 2, 3, 4], [1, 2, 3, 4], [1, 2, 3, 4], [1, 2, 3, -1]], 'left')).toThrow(/非负整数/);
    expect(() => slideRowLeft([2, 2])).toThrow(/长度必须为 4/);
  });
});
