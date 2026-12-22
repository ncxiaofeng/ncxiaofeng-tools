import { Clock, Dices, LayoutGrid, Sparkles, Star, type LucideIcon } from 'lucide-react';
import { CATEGORIES } from '../registry/categories';
import type { ToolCategory } from '../registry/types';
import { ToolIcon } from '../shared/ui/ToolIcon';

/** 首页快捷视角（不直接对应单一分类）。 */
export type HomeView = 'all' | 'featured' | 'fun' | 'favorites' | 'recent';

export interface HomeSidebarProps {
  view: HomeView;
  category: ToolCategory | null;
  categoryCounts: Readonly<Record<ToolCategory, number>>;
  readyCount: number;
  funCount: number;
  favoriteCount: number;
  recentCount: number;
  onSelectView: (view: HomeView) => void;
  onSelectCategory: (category: ToolCategory) => void;
}

interface ViewItem {
  id: HomeView;
  label: string;
  icon: LucideIcon;
}

const VIEW_ITEMS: readonly ViewItem[] = [
  { id: 'all', label: '全部分类', icon: LayoutGrid },
  { id: 'featured', label: '精选推荐', icon: Sparkles },
  { id: 'fun', label: '有趣好玩', icon: Dices },
  { id: 'favorites', label: '我的收藏', icon: Star },
  { id: 'recent', label: '最近使用', icon: Clock },
];

const MOBILE_ITEM =
  'inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-1.5 text-[12px] font-medium transition-natural';
const DESKTOP_ITEM =
  'lg:relative lg:mb-0.5 lg:flex lg:w-full lg:rounded-[var(--radius-control)] lg:border-transparent lg:px-3 lg:py-2 lg:text-[13px]';
const MOBILE_INACTIVE =
  'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink';
const MOBILE_ACTIVE = 'border-accent/40 bg-accent-soft text-accent';
const DESKTOP_INACTIVE = 'lg:bg-transparent';
const DESKTOP_ACTIVE = 'lg:bg-elevated lg:text-ink lg:shadow-[var(--rim-light)]';

function itemClassName(active: boolean): string {
  return `${MOBILE_ITEM} ${DESKTOP_ITEM} ${
    active ? `${MOBILE_ACTIVE} ${DESKTOP_ACTIVE}` : `${MOBILE_INACTIVE} ${DESKTOP_INACTIVE}`
  }`;
}

export function HomeSidebar({
  view,
  category,
  categoryCounts,
  readyCount,
  funCount,
  favoriteCount,
  recentCount,
  onSelectView,
  onSelectCategory,
}: HomeSidebarProps) {
  const countFor = (id: HomeView): number | null => {
    switch (id) {
      case 'all':
        return readyCount;
      case 'fun':
        return funCount;
      case 'favorites':
        return favoriteCount;
      case 'recent':
        return recentCount;
      default:
        return null;
    }
  };

  const viewItems = VIEW_ITEMS.filter(
    (item) =>
      (item.id !== 'favorites' || favoriteCount > 0) && (item.id !== 'recent' || recentCount > 0),
  );

  return (
    <nav
      aria-label="首页目录导航"
      className="filmstrip-scroll -mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1 lg:sticky lg:top-[72px] lg:mx-0 lg:block lg:max-h-[calc(100vh-96px)] lg:self-start lg:overflow-x-hidden lg:overflow-y-auto lg:px-0 lg:pb-0"
    >
      <div className="flex shrink-0 items-center gap-1.5 lg:flex-col lg:items-stretch lg:gap-0.5">
        <p className="hidden px-3 pb-2 font-mono text-[10px] tracking-[0.16em] text-ink-faint lg:block">
          快捷视角
        </p>
        {viewItems.map((item) => {
          const Icon = item.icon;
          const active = view === item.id && (item.id !== 'all' || category === null);
          const count = countFor(item.id);
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              aria-label={count === null ? item.label : `${item.label}，${count} 项`}
              onClick={() => onSelectView(item.id)}
              className={itemClassName(active)}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 hidden h-4 w-[2px] -translate-y-1/2 rounded-full bg-accent lg:block"
                />
              )}
              <Icon size={14} strokeWidth={1.8} className="shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{item.label}</span>
              {count !== null && (
                <span
                  className={`ml-auto pl-2 font-mono text-[10px] tabular-nums ${
                    active ? 'text-accent' : 'text-ink-faint'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div aria-hidden="true" className="hidden lg:my-4 lg:block lg:h-px lg:bg-line" />

      <div className="flex shrink-0 items-center gap-1.5 lg:flex-col lg:items-stretch lg:gap-0.5">
        <p className="hidden px-3 pb-2 font-mono text-[10px] tracking-[0.16em] text-ink-faint lg:block">
          领域分类
        </p>
        {CATEGORIES.map((item) => {
          const active = view === 'all' && category === item.id;
          const count = categoryCounts[item.id] ?? 0;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={active}
              aria-label={`${item.name}，${count} 项已上线`}
              onClick={() => onSelectCategory(item.id)}
              className={itemClassName(active)}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute left-0 top-1/2 hidden h-4 w-[2px] -translate-y-1/2 rounded-full bg-accent lg:block"
                />
              )}
              <ToolIcon name={item.icon} size={14} className="shrink-0" />
              <span className="whitespace-nowrap">{item.name}</span>
              <span
                className={`ml-auto pl-2 font-mono text-[10px] tabular-nums ${
                  active ? 'text-accent' : 'text-ink-faint'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
