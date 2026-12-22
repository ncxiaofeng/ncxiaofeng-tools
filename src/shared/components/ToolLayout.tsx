import { ArrowLeft, ShieldCheck, Star } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORY_MAP } from '../../registry/categories';
import type { ToolCategory, ToolRuntime } from '../../registry/types';
import { useAppStore } from '../store';
import { ToolIcon } from '../ui/ToolIcon';
import { RuntimeBadge } from './RuntimeBadge';

export interface ToolLayoutProps {
  toolId: string;
  title: string;
  description: string;
  runtime: ToolRuntime;
  category?: ToolCategory;
  icon?: string;
  layout?: 'split' | 'single';
  headerActions?: ReactNode;
  children: ReactNode;
}

/** 所有工具页统一复用的外壳：面包屑、运行模式、收藏、操作槽与隐私声明。 */
export function ToolLayout({
  toolId,
  title,
  description,
  runtime,
  category,
  icon,
  layout = 'split',
  headerActions,
  children,
}: ToolLayoutProps) {
  const favorites = useAppStore((state) => state.favorites);
  const toggleFavorite = useAppStore((state) => state.toggleFavorite);
  const favorite = favorites.includes(toolId);
  const categoryMeta = category ? CATEGORY_MAP[category] : undefined;

  return (
    <div className="min-h-screen bg-canvas">
      <header className="glass sticky top-0 z-30 border-b border-line">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-4 px-5 py-3.5">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-control)] px-2 py-1 text-sm text-ink-soft transition-natural hover:bg-elevated hover:text-ink"
          >
            <ArrowLeft size={16} strokeWidth={1.8} />
            返回首页
          </Link>
          <nav
            aria-label="面包屑"
            className="hidden font-mono text-[11px] tracking-wide text-ink-faint sm:block"
          >
            首页 / 工具 / {title}
          </nav>
          <div className="ml-auto flex items-center gap-2.5">
            <RuntimeBadge runtime={runtime} />
            <button
              type="button"
              aria-label={favorite ? '取消收藏' : '收藏工具'}
              aria-pressed={favorite}
              onClick={() => toggleFavorite(toolId)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
            >
              <Star
                size={17}
                strokeWidth={1.8}
                fill={favorite ? 'currentColor' : 'none'}
                className={favorite ? 'text-accent' : ''}
              />
            </button>
            {headerActions}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1400px] px-5 py-9">
        <div className="mb-9 flex items-start gap-4">
          {icon && (
            <div className="surface-card flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-card)] text-ink">
              <ToolIcon name={icon} size={22} />
            </div>
          )}
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-[28px]">{title}</h1>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{description}</p>
            {categoryMeta && <p className="mt-2 text-xs text-ink-faint">{categoryMeta.name}</p>}
          </div>
        </div>

        <main
          className={
            layout === 'split'
              ? 'grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]'
              : 'mx-auto w-full max-w-4xl'
          }
        >
          {children}
        </main>

        <footer className="mt-14 flex items-center gap-2 border-t border-line pt-6 text-xs text-ink-faint">
          <ShieldCheck size={14} strokeWidth={1.8} />
          所有文件仅在浏览器本地处理，不会上传至任何服务器。
        </footer>
      </div>
    </div>
  );
}
