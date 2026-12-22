import { Lightbulb, RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Switch } from '../../shared/ui/Switch';
import {
  SUDOKU_DIFFICULTY_LABEL,
  createPuzzle,
  findHint,
  getConflicts,
  isValidSolution,
  type CreatedPuzzle,
  type SudokuDifficulty,
  type SudokuGrid,
} from './engine/sudoku';

interface GameState extends CreatedPuzzle {
  grid: SudokuGrid;
  completed: boolean;
}

type NotesGrid = number[][][];

function startGame(difficulty: SudokuDifficulty): GameState {
  const created = createPuzzle(difficulty);
  return {
    ...created,
    grid: created.puzzle.map((row) => [...row]),
    completed: false,
  };
}

function emptyNotes(): NotesGrid {
  return Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => [] as number[]));
}

function cloneNotes(notes: NotesGrid): NotesGrid {
  return notes.map((row) => row.map((cell) => [...cell]));
}

function formatElapsed(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

function sameBox(rowA: number, columnA: number, rowB: number, columnB: number): boolean {
  return Math.floor(rowA / 3) === Math.floor(rowB / 3) && Math.floor(columnA / 3) === Math.floor(columnB / 3);
}

/** WP-6：数独挑战（难度挖空、候选数笔记、行列宫冲突高亮、提示与计时）。 */
export default function GameSudoku() {
  const [game, setGame] = useState<GameState>(() => startGame('easy'));
  const [notes, setNotes] = useState<NotesGrid>(() => emptyNotes());
  const [selected, setSelected] = useState<{ row: number; column: number } | null>(null);
  const [noteMode, setNoteMode] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (game.completed) return undefined;
    const timer = window.setInterval(() => setElapsed((previous) => previous + 1), 1000);
    return () => window.clearInterval(timer);
  }, [game.completed]);

  const conflictKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const conflict of getConflicts(game.grid)) keys.add(`${conflict.row}-${conflict.column}`);
    return keys;
  }, [game.grid]);

  const selectedValue =
    selected === null ? 0 : game.grid[selected.row]?.[selected.column] ?? 0;
  const remaining = game.grid.flat().filter((value) => value === 0).length;

  const newGame = (difficulty: SudokuDifficulty = game.difficulty) => {
    setGame(startGame(difficulty));
    setNotes(emptyNotes());
    setSelected(null);
    setElapsed(0);
    setMessage('');
  };

  const changeDifficulty = (difficulty: SudokuDifficulty) => {
    newGame(difficulty);
  };

  const applyValue = (value: number) => {
    if (!selected || game.completed) return;
    const { row, column } = selected;
    if (game.puzzle[row]![column] !== 0) return;
    const current = game.grid[row]![column]!;
    if (value === 0) {
      if (current === 0 && notes[row]![column]!.length === 0) return;
      setGame((previous) => ({
        ...previous,
        grid: previous.grid.map((line, rowIndex) =>
          rowIndex === row ? line.map((cell, columnIndex) => (columnIndex === column ? 0 : cell)) : line,
        ),
        completed: false,
      }));
      setNotes((previous) => {
        const next = cloneNotes(previous);
        next[row]![column] = [];
        return next;
      });
      setMessage('');
      return;
    }
    if (noteMode && current === 0) {
      setNotes((previous) => {
        const next = cloneNotes(previous);
        const cell = next[row]![column]!;
        const existing = cell.indexOf(value);
        if (existing >= 0) cell.splice(existing, 1);
        else cell.push(value);
        cell.sort((a, b) => a - b);
        return next;
      });
      return;
    }
    const nextGrid = game.grid.map((line, rowIndex) =>
      rowIndex === row ? line.map((cell, columnIndex) => (columnIndex === column ? value : cell)) : line,
    );
    const completed = isValidSolution(nextGrid);
    setGame((previous) => ({ ...previous, grid: nextGrid, completed }));
    setNotes((previous) => {
      const next = cloneNotes(previous);
      next[row]![column] = [];
      for (let r = 0; r < 9; r += 1) {
        for (let c = 0; c < 9; c += 1) {
          if (r === row && c === column) continue;
          if (r === row || c === column || sameBox(r, c, row, column)) {
            next[r]![c] = next[r]![c]!.filter((candidate) => candidate !== value);
          }
        }
      }
      return next;
    });
    setMessage(completed ? '完成！本局数独已解出。' : '');
  };

  const requestHint = () => {
    if (game.completed) return;
    const hint = findHint(game.grid, game.solution);
    if (!hint) return;
    const nextGrid = game.grid.map((line, rowIndex) =>
      rowIndex === hint.row
        ? line.map((cell, columnIndex) => (columnIndex === hint.column ? hint.value : cell))
        : line,
    );
    const completed = isValidSolution(nextGrid);
    setGame((previous) => ({ ...previous, grid: nextGrid, completed }));
    setNotes((previous) => {
      const next = cloneNotes(previous);
      next[hint.row]![hint.column] = [];
      return next;
    });
    setSelected({ row: hint.row, column: hint.column });
    setMessage(completed ? '提示填入了最后一格，完成！' : `已在第 ${hint.row + 1} 行第 ${hint.column + 1} 列填入提示。`);
  };

  return (
    <ToolLayout
      toolId="game-sudoku"
      title="数独挑战"
      description="回溯法生成唯一解数独：简单 / 中等 / 困难挖空、候选数笔记、行列宫冲突高亮、提示与计时"
      runtime="local"
      category="daily"
      icon="Grid2x2"
      headerActions={
        <span className="rounded-[var(--radius-pill)] border border-line bg-elevated px-2.5 py-1 font-mono text-[12px] tabular-nums text-ink">
          {formatElapsed(elapsed)}
        </span>
      }
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="难度" hint={`${game.holes} 个空格`}>
          <FluidSegmented
            layoutId="game-sudoku-difficulty"
            ariaLabel="数独难度"
            options={(['easy', 'medium', 'hard'] as const).map((value) => ({
              value,
              label: SUDOKU_DIFFICULTY_LABEL[value],
            }))}
            value={game.difficulty}
            onChange={changeDifficulty}
            compact
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">
            每个题目都经过唯一解校验；切换难度会开始新的一局。
          </p>
        </PanelSection>

        <PanelSection title="笔记与工具">
          <div className="flex items-center justify-between gap-2 text-[12px] text-ink-soft">
            <span>候选数笔记模式</span>
            <Switch checked={noteMode} onChange={setNoteMode} ariaLabel="候选数笔记模式" />
          </div>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            开启后在空格点选数字会记录候选数；关闭后填入正式数字会自动清理同行、同列、同宫的候选数。
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={<Lightbulb size={14} />} disabled={game.completed} onClick={requestHint}>
              提示一格
            </Button>
            <Button size="sm" variant="ghost" icon={<RefreshCw size={14} />} onClick={() => newGame()}>
              重新开始
            </Button>
          </div>
        </PanelSection>

        <PanelSection title="进度">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
              <p className="text-[10px] text-ink-faint">用时</p>
              <p className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-ink">
                {formatElapsed(elapsed)}
              </p>
            </div>
            <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
              <p className="text-[10px] text-ink-faint">剩余空格</p>
              <p className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-ink">{remaining}</p>
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            输入数字后会实时检查行、列、3×3 宫内冲突；给定数字不可修改。
          </p>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col items-center gap-4">
        <section className="surface-card w-full max-w-[520px] min-w-0 rounded-[var(--radius-card)] p-3">
          <div
            role="grid"
            aria-label="数独棋盘"
            className="grid grid-cols-3 gap-1.5 rounded-[var(--radius-control)] border border-line bg-elevated p-1.5"
          >
            {[0, 1, 2].map((boxRow) =>
              [0, 1, 2].map((boxColumn) => (
                <div
                  key={`${boxRow}-${boxColumn}`}
                  className="grid grid-cols-3 gap-px overflow-hidden rounded-[5px] border border-line bg-line"
                >
                  {[0, 1, 2].map((localRow) =>
                    [0, 1, 2].map((localColumn) => {
                      const row = boxRow * 3 + localRow;
                      const column = boxColumn * 3 + localColumn;
                      const value = game.grid[row]![column]!;
                      const given = game.puzzle[row]![column] !== 0;
                      const isSelected = selected?.row === row && selected?.column === column;
                      const isConflict = conflictKeys.has(`${row}-${column}`);
                      const isPeer =
                        selected !== null &&
                        !isSelected &&
                        (selected.row === row ||
                          selected.column === column ||
                          sameBox(selected.row, selected.column, row, column));
                      const sameValue = selectedValue !== 0 && value === selectedValue && !isSelected;
                      const cellNotes = notes[row]![column]!;
                      return (
                        <button
                          key={`${row}-${column}`}
                          type="button"
                          role="gridcell"
                          aria-label={`第 ${row + 1} 行第 ${column + 1} 列${value === 0 ? ' 空格' : ` ${value}`}`}
                          aria-selected={isSelected}
                          onClick={() => {
                            setSelected({ row, column });
                            setMessage('');
                          }}
                          className={`flex aspect-square min-w-0 items-center justify-center font-mono leading-none transition-fast ${
                            isConflict
                              ? 'bg-accent-soft text-accent'
                              : isSelected
                                ? 'bg-accent-soft text-ink'
                                : sameValue
                                  ? 'bg-accent-soft/70 text-ink'
                                  : isPeer
                                    ? 'bg-elevated text-ink'
                                    : 'bg-surface text-ink'
                          } ${given ? 'font-semibold' : 'font-normal'}`}
                        >
                          {value !== 0 ? (
                            <span className="text-[17px] tabular-nums sm:text-[20px]">{value}</span>
                          ) : cellNotes.length > 0 ? (
                            <span className="grid h-full w-full grid-cols-3 grid-rows-3 place-items-center p-0.5 text-[7px] leading-none text-ink-faint sm:text-[8px]">
                              {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((candidate) => (
                                <span
                                  key={candidate}
                                  className={cellNotes.includes(candidate) ? 'text-ink-soft' : 'invisible'}
                                >
                                  {candidate}
                                </span>
                              ))}
                            </span>
                          ) : null}
                        </button>
                      );
                    }),
                  )}
                </div>
              )),
            )}
          </div>

          {game.completed && (
            <div
              role="status"
              className="mt-3 rounded-[var(--radius-control)] border border-accent/30 bg-accent-soft px-3 py-2.5 text-center text-[12px] font-medium text-accent"
            >
              完成！用时 {formatElapsed(elapsed)} · 难度 {SUDOKU_DIFFICULTY_LABEL[game.difficulty]}
            </div>
          )}

          <div className="mt-3 grid grid-cols-5 gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((value) => (
              <button
                key={value}
                type="button"
                disabled={game.completed}
                aria-label={`填入 ${value}`}
                onClick={() => applyValue(value)}
                className="h-10 rounded-[var(--radius-control)] border border-line bg-surface font-mono text-[15px] font-medium tabular-nums text-ink transition-natural hover:border-line-strong hover:bg-elevated disabled:opacity-40"
              >
                {value}
              </button>
            ))}
            <button
              type="button"
              disabled={game.completed}
              onClick={() => applyValue(0)}
              className="col-span-4 h-10 rounded-[var(--radius-control)] border border-line bg-surface font-mono text-[12px] text-ink-soft transition-natural hover:border-line-strong hover:bg-elevated disabled:opacity-40"
            >
              擦除 / 清空笔记
            </button>
          </div>

          {message && (
            <p role="status" className="mt-2 text-center font-mono text-[11px] text-ink-faint">
              {message}
            </p>
          )}
        </section>

        <p className="text-center font-mono text-[10px] leading-relaxed text-ink-faint">
          候选数笔记 · 冲突实时高亮 · 每局唯一解
        </p>
      </div>
    </ToolLayout>
  );
}
