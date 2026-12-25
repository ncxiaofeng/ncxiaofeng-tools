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
  layout?: 'split' | 'single' | 'studio';
  headerActions?: ReactNode;
  /** 隐私说明；AI 等需要说明数据去向的工具可覆盖默认的「仅本地处理」声明。 */
  privacyNote?: string;
  children: ReactNode;
}

/** 默认隐私声明（纯本地工具）；需要向第三方 AI 服务发送数据的工具应显式传入 privacyNote。 */
export const DEFAULT_PRIVACY_NOTE = '所有文件仅在浏览器本地处理，不会上传至任何服务器。';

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
  privacyNote = DEFAULT_PRIVACY_NOTE,
  children,
}: ToolLayoutProps) {
  const favorites = useAppStore((state) => state.favorites);
  const toggleFavorite = useAppStore((state) => state.toggleFavorite);
  const favorite = favorites.includes(toolId);
  const categoryMeta = category ? CATEGORY_MAP[category] : undefined;

  const backLink = (
    <Link
      to="/"
      className="inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] px-2 py-1 text-sm text-ink-soft transition-natural hover:bg-elevated hover:text-ink"
    >
      <ArrowLeft size={16} strokeWidth={1.8} />
      <span className="hidden sm:inline">返回首页</span>
      <span className="sm:hidden" aria-label="返回首页">
        返回
      </span>
    </Link>
  );

  const favoriteButton = (
    <button
      type="button"
      aria-label={favorite ? '取消收藏' : '收藏工具'}
      aria-pressed={favorite}
      onClick={() => toggleFavorite(toolId)}
      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
    >
      <Star
        size={17}
        strokeWidth={1.8}
        fill={favorite ? 'currentColor' : 'none'}
        className={favorite ? 'text-accent' : ''}
      />
    </button>
  );

  if (layout === 'studio') {
    return (
      // 扣除全局 TopBar 的 56px，锁定单视口，杜绝外层垂直滚动条与双滚动条。
      <div className="flex h-[calc(100vh-56px)] min-h-0 flex-col bg-canvas max-lg:overflow-y-auto lg:overflow-hidden">
        <header className="glass-strong z-30 flex h-[var(--studio-bar-h)] shrink-0 items-center gap-2 border-b border-line px-4">
          {backLink}
          <span className="hidden h-4 w-px bg-line sm:block" aria-hidden="true" />
          <h1 className="shrink-0 truncate text-[13px] font-semibold tracking-tight text-ink">
            {title}
          </h1>
          <span className="hidden truncate text-[12px] text-ink-soft lg:block">
            {description}
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <RuntimeBadge runtime={runtime} />
            {favoriteButton}
            {headerActions}
          </div>
        </header>

        <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_var(--studio-panel-w)]">
          {children}
        </main>

        <span className="sr-only">
          <ShieldCheck size={14} strokeWidth={1.8} />
          {privacyNote}
        </span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas">
      <header className="glass sticky top-14 z-30 border-b border-line">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-4 px-5 py-3.5">
          {backLink}
          <nav
            aria-label="面包屑"
            className="hidden font-mono text-[11px] tracking-wide text-ink-faint sm:block"
          >
            首页 / 工具 / {title}
          </nav>
          <div className="ml-auto flex items-center gap-2.5">
            <RuntimeBadge runtime={runtime} />
            {favoriteButton}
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
          {privacyNote}
        </footer>
      </div>
    </div>
  );
}
