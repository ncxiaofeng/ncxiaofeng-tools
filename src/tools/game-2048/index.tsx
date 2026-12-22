import { RotateCcw, Undo2 } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import {
  addRandomTile,
  canMove,
  createInitialBoard,
  hasWon,
  moveBoard,
  type Board,
  type Direction,
} from './engine/game2048';

type GameStatus = 'playing' | 'won' | 'over';
type TileTheme = 'classic' | 'mono';

interface HistoryEntry {
  board: Board;
  score: number;
  status: GameStatus;
  keepPlaying: boolean;
}

const BEST_STORAGE_KEY = 'fengtools-game-2048-best';

const CLASSIC_TILES: Readonly<Record<number, { background: string; color: string }>> = {
  0: { background: 'transparent', color: 'transparent' },
  2: { background: '#eee4da', color: '#776e65' },
  4: { background: '#ede0c8', color: '#776e65' },
  8: { background: '#f2b179', color: '#ffffff' },
  16: { background: '#f59563', color: '#ffffff' },
  32: { background: '#f67c5f', color: '#ffffff' },
  64: { background: '#f65e3b', color: '#ffffff' },
  128: { background: '#edcf72', color: '#ffffff' },
  256: { background: '#edcc61', color: '#ffffff' },
  512: { background: '#edc850', color: '#ffffff' },
  1024: { background: '#edc53f', color: '#ffffff' },
  2048: { background: '#edc22e', color: '#ffffff' },
};

const MONO_TILES: Readonly<Record<number, { background: string; color: string }>> = {
  0: { background: 'transparent', color: 'transparent' },
  2: { background: '#22262f', color: '#f3f4f6' },
  4: { background: '#2c323d', color: '#f3f4f6' },
  8: { background: '#3a4250', color: '#f3f4f6' },
  16: { background: '#4a5363', color: '#f3f4f6' },
  32: { background: '#5d6779', color: '#ffffff' },
  64: { background: '#727d91', color: '#ffffff' },
  128: { background: '#8c96a8', color: '#111318' },
  256: { background: '#a4adbc', color: '#111318' },
  512: { background: '#bcc4d0', color: '#111318' },
  1024: { background: '#d4dae3', color: '#111318' },
  2048: { background: '#f3f4f6', color: '#111318' },
};

function readBest(): number {
  try {
    const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
    const parsed = raw === null ? 0 : Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

function saveBest(value: number): void {
  try {
    window.localStorage.setItem(BEST_STORAGE_KEY, String(value));
  } catch {
    // 隐私模式下忽略持久化失败
  }
}

function tileStyle(value: number, theme: TileTheme): { background: string; color: string } {
  const palette = theme === 'classic' ? CLASSIC_TILES : MONO_TILES;
  return palette[value] ?? {
    background: theme === 'classic' ? '#3c3a32' : '#f3f4f6',
    color: theme === 'classic' ? '#ffffff' : '#111318',
  };
}

/** WP-6：极简 2048（纯逻辑状态机 + 键盘 / 触控 + 撤回一步 + 最高分持久化）。 */
export default function Game2048() {
  const [board, setBoard] = useState<Board>(() => createInitialBoard());
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => readBest());
  const [status, setStatus] = useState<GameStatus>('playing');
  const [keepPlaying, setKeepPlaying] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [theme, setTheme] = useState<TileTheme>('classic');
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    saveBest(best);
  }, [best]);

  const newGame = useCallback(() => {
    setBoard(createInitialBoard());
    setScore(0);
    setStatus('playing');
    setKeepPlaying(false);
    setHistory([]);
  }, []);

  const move = useCallback(
    (direction: Direction) => {
      if (status !== 'playing') return;
      const result = moveBoard(board, direction);
      if (!result.moved) return;
      const spawned = addRandomTile(result.board);
      const nextBoard = spawned.board;
      const nextScore = score + result.scoreGained;
      setHistory([{ board, score, status, keepPlaying }]);
      setBoard(nextBoard);
      setScore(nextScore);
      setBest((previous) => Math.max(previous, nextScore));
      if (!keepPlaying && hasWon(nextBoard)) {
        setStatus('won');
      } else if (!canMove(nextBoard)) {
        setStatus('over');
      } else {
        setStatus('playing');
      }
    },
    [board, keepPlaying, score, status],
  );

  const undo = useCallback(() => {
    const previous = history[history.length - 1];
    if (!previous) return;
    setBoard(previous.board);
    setScore(previous.score);
    setStatus(previous.status);
    setKeepPlaying(previous.keepPlaying);
    setHistory([]);
  }, [history]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      const direction: Direction | null =
        key === 'ArrowLeft' || key === 'a'
          ? 'left'
          : key === 'ArrowRight' || key === 'd'
            ? 'right'
            : key === 'ArrowUp' || key === 'w'
              ? 'up'
              : key === 'ArrowDown' || key === 's'
                ? 'down'
                : null;
      if (!direction) return;
      event.preventDefault();
      move(direction);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [move]);

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    if (touch) touchStart.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const start = touchStart.current;
    touchStart.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const threshold = 24;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return;
    if (Math.abs(dx) >= Math.abs(dy)) {
      move(dx > 0 ? 'right' : 'left');
    } else {
      move(dy > 0 ? 'down' : 'up');
    }
  };

  const overlay = status === 'over' || (status === 'won' && !keepPlaying);

  return (
    <ToolLayout
      toolId="game-2048"
      title="极简 2048"
      description="四向滑动合并的纯逻辑 2048：键盘方向键 / WASD / 触控、撤回一步与本地最高分"
      runtime="local"
      category="daily"
      icon="Gamepad2"
      headerActions={
        <Button size="sm" icon={<RotateCcw size={14} />} onClick={newGame}>
          新游戏
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-2 gap-3">
          <div className="surface-card rounded-[var(--radius-card)] p-3.5">
            <p className="text-[11px] text-ink-faint">当前得分</p>
            <p className="mt-1 font-mono text-[24px] font-semibold tabular-nums text-ink">
              {score}
            </p>
          </div>
          <div className="surface-card rounded-[var(--radius-card)] p-3.5">
            <p className="text-[11px] text-ink-faint">最高分</p>
            <p className="mt-1 font-mono text-[24px] font-semibold tabular-nums text-accent">
              {best}
            </p>
          </div>
        </div>

        <PanelSection title="操作">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={<Undo2 size={14} />} disabled={history.length === 0} onClick={undo}>
              撤回一步
            </Button>
            <Button size="sm" variant="ghost" icon={<RotateCcw size={14} />} onClick={newGame}>
              重新开始
            </Button>
          </div>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            方向键或 WASD 移动，手机端在棋盘上滑动。相同数字相碰合并一次，每次移动后随机生成 2 或 4。
          </p>
        </PanelSection>

        <PanelSection title="棋盘配色">
          <FluidSegmented
            layoutId="game-2048-theme"
            ariaLabel="棋盘配色"
            options={[
              { value: 'classic', label: '经典暖色' },
              { value: 'mono', label: '暗房灰阶' },
            ]}
            value={theme}
            onChange={setTheme}
            compact
          />
        </PanelSection>

        <div className="surface-card rounded-[var(--radius-card)] p-4">
          <p className="text-[12px] leading-relaxed text-ink-soft">
            目标是在 4×4 棋盘中合成
            <span className="mx-1 font-mono font-semibold text-accent">2048</span>
            方块。最高分保存在当前浏览器本地，不会上传。
          </p>
        </div>
      </div>

      <div className="flex min-w-0 flex-col items-center gap-4">
        <div
          role="group"
          aria-label="2048 棋盘"
          className="relative w-full max-w-[460px] touch-none select-none"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="grid grid-cols-4 gap-2 rounded-[var(--radius-card)] border border-line bg-elevated p-2 shadow-[var(--rim-light)]">
            {board.flatMap((row, rowIndex) =>
              row.map((value, columnIndex) => {
                const style = tileStyle(value, theme);
                const digits = String(value).length;
                const fontSize =
                  value === 0
                    ? 'text-2xl'
                    : digits <= 2
                      ? 'text-[28px] sm:text-[34px]'
                      : digits === 3
                        ? 'text-[22px] sm:text-[26px]'
                        : 'text-[17px] sm:text-[21px]';
                return (
                  <div
                    key={`${rowIndex}-${columnIndex}`}
                    aria-label={value === 0 ? '空格' : `方块 ${value}`}
                    className={`flex aspect-square items-center justify-center rounded-[8px] font-mono font-semibold tabular-nums transition-natural ${fontSize}`}
                    style={{
                      backgroundColor: style.background,
                      color: style.color,
                      border: value === 0 ? '1px solid var(--border-subtle)' : undefined,
                      boxShadow: value === 0 ? undefined : 'var(--rim-light)',
                    }}
                  >
                    {value === 0 ? '' : value}
                  </div>
                );
              }),
            )}
          </div>

          {overlay && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] bg-canvas/80 p-6 text-center backdrop-blur-sm">
              <p className="text-[20px] font-semibold text-ink">
                {status === 'won' ? '达成 2048！' : '游戏结束'}
              </p>
              <p className="text-[12px] text-ink-soft">
                {status === 'won' ? '可以继续挑战更高分数。' : `本局得分 ${score}，最高分 ${best}`}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {status === 'won' && (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      setKeepPlaying(true);
                      setStatus('playing');
                    }}
                  >
                    继续挑战
                  </Button>
                )}
                <Button
                  size="sm"
                  variant={status === 'won' ? 'secondary' : 'primary'}
                  icon={<RotateCcw size={14} />}
                  onClick={newGame}
                >
                  重新开始
                </Button>
              </div>
            </div>
          )}
        </div>

        <p className="font-mono text-[10px] tabular-nums text-ink-faint">
          4 × 4 · 每一步只合并一次 · 支持撤回一步
        </p>
      </div>
    </ToolLayout>
  );
}
