import { Monitor, Moon, Search, Sun } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../shared/store';

export function TopBar() {
  const theme = useAppStore((state) => state.theme);
  const setTheme = useAppStore((state) => state.setTheme);
  const setCommandOpen = useAppStore((state) => state.setCommandOpen);

  const ThemeIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;
  const themeLabel = theme === 'light' ? '浅色' : theme === 'dark' ? '深色' : '跟随系统';
  const next = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';

  return (
    <header className="glass sticky top-0 z-40 border-b border-line">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-4 px-5">
        <Link to="/" className="flex items-center gap-2.5 rounded-[var(--radius-control)]">
          <span className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] bg-accent text-sm font-semibold text-accent-ink">
            枫
          </span>
          <span className="flex flex-col leading-none">
            <span className="text-sm font-semibold tracking-tight text-ink">小枫工具箱</span>
            <span className="mt-1 font-mono text-[10px] tracking-[0.18em] text-ink-faint">FENGTOOLS</span>
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            aria-label="打开全局搜索"
            className="inline-flex h-9 items-center gap-2 rounded-[var(--radius-control)] border border-line bg-surface px-3 text-sm text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
          >
            <Search size={15} strokeWidth={1.8} />
            <span className="hidden sm:inline">搜索工具</span>
            <kbd className="ml-2 hidden rounded border border-line bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-ink-faint sm:inline">
              ⌘ K
            </kbd>
          </button>
          <button
            type="button"
            onClick={() => setTheme(next)}
            aria-label={`当前主题：${themeLabel}，点击切换`}
            title={themeLabel}
            className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
          >
            <ThemeIcon size={17} strokeWidth={1.8} />
          </button>
        </div>
      </div>
    </header>
  );
}
