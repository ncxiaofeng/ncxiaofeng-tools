import { Clock, Search, ShieldCheck, Sparkles, Star } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { CATEGORIES } from '../registry/categories';
import { TOOLS, getToolById } from '../registry/tools';
import type { ToolCategory, ToolMeta } from '../registry/types';
import { EmptyState } from '../shared/components/EmptyState';
import { useAppStore } from '../shared/store';
import { Segmented } from '../shared/ui';
import { ToolCard } from './ToolCard';

type Filter = 'all' | ToolCategory;

interface SectionProps {
  icon?: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
}

function Section({ icon, title, description, children }: SectionProps) {
  return (
    <section className="mt-14">
      <div className="mb-5 flex items-baseline gap-2.5">
        {icon && <span className="text-ink-faint">{icon}</span>}
        <h2 className="text-base font-semibold tracking-tight text-ink">{title}</h2>
        {description && <span className="text-xs text-ink-faint">{description}</span>}
      </div>
      {children}
    </section>
  );
}

function Grid({ tools }: { tools: readonly ToolMeta[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {tools.map((tool) => (
        <ToolCard key={tool.id} tool={tool} featured={tool.featured} />
      ))}
    </div>
  );
}

const FILTER_OPTIONS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: '全部' },
  ...CATEGORIES.map((category) => ({ value: category.id as Filter, label: category.name })),
];

export function HomePage() {
  const [filter, setFilter] = useState<Filter>('all');
  const favorites = useAppStore((state) => state.favorites);
  const recentTools = useAppStore((state) => state.recentTools);
  const setCommandOpen = useAppStore((state) => state.setCommandOpen);

  const favoriteTools = useMemo(
    () => favorites.map(getToolById).filter((tool): tool is ToolMeta => Boolean(tool)),
    [favorites],
  );
  const recent = useMemo(
    () => recentTools.map(getToolById).filter((tool): tool is ToolMeta => Boolean(tool)),
    [recentTools],
  );
  const featured = useMemo(() => TOOLS.filter((tool) => tool.featured), []);
  const filtered = useMemo(
    () => (filter === 'all' ? TOOLS : TOOLS.filter((tool) => tool.category === filter)),
    [filter],
  );

  return (
    <div>
      <section className="relative overflow-hidden border-b border-line">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(ellipse_at_top,var(--accent-soft),transparent_70%)] opacity-60" />
        <div className="relative mx-auto max-w-[1400px] px-5 py-20 sm:py-28">
          <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-line bg-surface px-3 py-1.5 text-[11px] tracking-wide text-ink-soft">
            <ShieldCheck size={13} strokeWidth={1.8} />
            本地优先 · 零上传 · 原画质
          </span>
          <h1 className="mt-6 max-w-3xl text-4xl font-semibold leading-[1.15] tracking-tight text-ink sm:text-5xl">
            把复杂的工具，
            <br className="hidden sm:block" />
            留在你的浏览器里。
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-ink-soft sm:text-base">
            图片、文本、音视频与日常计算一站集齐。所有文件只在本地处理，即开即用，不做无谓上传。
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-transparent bg-accent px-4 text-sm font-medium text-accent-ink transition-natural hover:brightness-95"
            >
              <Search size={17} strokeWidth={1.8} />
              搜索工具
              <kbd className="ml-1 rounded border border-white/25 px-1.5 py-0.5 font-mono text-[10px] text-accent-ink/80">
                ⌘ K
              </kbd>
            </button>
            <a
              href="#all-tools"
              className="inline-flex h-10 items-center rounded-[var(--radius-control)] border border-line bg-surface px-4 text-sm font-medium text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
            >
              浏览全部工具
            </a>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1400px] px-5 pb-20">
        {favoriteTools.length > 0 && (
          <Section icon={<Star size={15} />} title="我的收藏" description="快速回到常用工具">
            <Grid tools={favoriteTools} />
          </Section>
        )}

        {recent.length > 0 && (
          <Section icon={<Clock size={15} />} title="最近使用" description="继续上次的进度">
            <Grid tools={recent} />
          </Section>
        )}

        {featured.length > 0 && (
          <Section icon={<Sparkles size={15} />} title="精选推荐" description="本期的旗舰工具">
            <Grid tools={featured} />
          </Section>
        )}

        <section id="all-tools" className="mt-14 scroll-mt-24">
          <div className="mb-5 flex flex-col gap-4">
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-base font-semibold tracking-tight text-ink">全部工具</h2>
              <span className="font-mono text-xs tabular-nums text-ink-faint">{filtered.length} 项</span>
            </div>
            <Segmented
              ariaLabel="按分类筛选工具"
              options={FILTER_OPTIONS}
              value={filter}
              onChange={setFilter}
            />
          </div>
          {filtered.length > 0 ? (
            <Grid tools={filtered} />
          ) : (
            <EmptyState title="这个分类还没有工具" description="我们正在规划中，敬请期待。" />
          )}
        </section>
      </div>
    </div>
  );
}
