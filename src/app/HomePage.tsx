import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  DatabaseBackup,
  Dices,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CATEGORIES, type CategoryMeta } from '../registry/categories';
import { searchTools } from '../registry/search';
import { TOOLS, getToolById, isReady } from '../registry/tools';
import type { ToolCategory, ToolMeta } from '../registry/types';
import { EmptyState } from '../shared/components/EmptyState';
import { pointerGlowLeave, pointerGlowMove } from '../shared/hooks/usePointerGlow';
import { useAppStore } from '../shared/store';
import { FluidSegmented } from '../shared/ui';
import { ToolIcon } from '../shared/ui/ToolIcon';
import { HomeMobileDock, type HomeMobilePanel } from './HomeMobileDock';
import { HomeRightRail } from './HomeRightRail';
import { HomeSidebar, type HomeView } from './HomeSidebar';
import { HomeWeatherStrip } from './HomeWeatherStrip';
import { ToolCard, ToolRow } from './ToolCard';

type CategoryFilter = 'all' | ToolCategory;
type Density = 'cards' | 'list';

const READY_TOOLS = TOOLS.filter(isReady);
const FUN_TOOLS = TOOLS.filter((tool) => isReady(tool) && tool.tags?.includes('fun'));
const FEATURED_TOOLS = TOOLS.filter((tool) => tool.featured);

const DENSITY_OPTIONS: readonly { value: Density; label: string }[] = [
  { value: 'cards', label: '卡片' },
  { value: 'list', label: '紧凑列表' },
];

const CATEGORY_FILTER_OPTIONS: readonly { value: CategoryFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  ...CATEGORIES.map((category) => ({ value: category.id as CategoryFilter, label: category.name })),
];

/** 热门场景快捷词：点击即填入内嵌实时搜索。 */
const QUICK_TERMS = ['EXIF 水印', 'PDF', '压缩', '房贷', '2048', '记账', '周期表'] as const;

interface CategorySectionData {
  meta: CategoryMeta;
  ready: ToolMeta[];
  soon: ToolMeta[];
}

/** 使用 crypto.getRandomValues 从趣味池中均匀抽取一项（无 crypto 时安全降级）。 */
export function pickRandomTool(pool: readonly ToolMeta[]): ToolMeta | undefined {
  if (pool.length === 0) return undefined;
  const buffer = new Uint32Array(1);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(buffer);
  } else {
    buffer[0] = Math.floor(Math.random() * 0x100000000);
  }
  return pool[buffer[0] % pool.length];
}

function ToolGrid({ tools, density }: { tools: readonly ToolMeta[]; density: Density }) {
  return (
    <div
      data-density={density}
      className={
        density === 'cards'
          ? 'grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-3'
          : 'grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-3 gap-2'
      }
    >
      {tools.map((tool) =>
        density === 'cards' ? (
          <ToolCard key={tool.id} tool={tool} featured={tool.featured} />
        ) : (
          <ToolRow key={tool.id} tool={tool} featured={tool.featured} />
        ),
      )}
    </div>
  );
}

function CategorySection({
  section,
  density,
}: {
  section: CategorySectionData;
  density: Density;
}) {
  const { meta, ready, soon } = section;
  return (
    <section
      id={`category-${meta.id}`}
      data-category={meta.id}
      aria-labelledby={`category-${meta.id}-title`}
      className="scroll-mt-24"
    >
      <header className="mb-3.5 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-soft shadow-[var(--rim-light)]">
          <ToolIcon name={meta.icon} size={18} />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3
              id={`category-${meta.id}-title`}
              className="text-[15px] font-semibold tracking-tight text-ink"
            >
              {meta.name}
            </h3>
            <span className="rounded-[var(--radius-pill)] border border-line bg-elevated px-2 py-0.5 font-mono text-[10px] tabular-nums text-ink-faint">
              {ready.length} 项
            </span>
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-ink-faint">{meta.description}</p>
        </div>
      </header>

      {ready.length > 0 && <ToolGrid tools={ready} density={density} />}

      {soon.length > 0 && (
        <div className={ready.length > 0 ? 'mt-3' : ''}>
          <p className="mb-2 flex items-center gap-2 font-mono text-[10px] tracking-[0.14em] text-ink-faint">
            <span aria-hidden="true" className="h-px flex-1 bg-line" />
            建设中 · 敬请期待
            <span aria-hidden="true" className="h-px flex-1 bg-line" />
          </p>
          <ToolGrid tools={soon} density={density} />
        </div>
      )}
    </section>
  );
}

export function HomePage() {
  const [view, setView] = useState<HomeView>('all');
  const [category, setCategory] = useState<ToolCategory | null>(null);
  const [query, setQuery] = useState('');
  const [density, setDensity] = useState<Density>('cards');
  const [mobilePanel, setMobilePanel] = useState<HomeMobilePanel | null>(null);
  const navigate = useNavigate();
  const searchRef = useRef<HTMLInputElement>(null);
  const pendingScroll = useRef<string | null>(null);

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

  const trimmedQuery = query.trim();
  const searching = trimmedQuery.length > 0;
  const results = useMemo(
    () => (searching ? searchTools(query, TOOLS) : []),
    [query, searching],
  );

  const categoryCounts = useMemo(() => {
    const counts = Object.fromEntries(
      CATEGORIES.map((meta) => [meta.id, 0]),
    ) as Record<ToolCategory, number>;
    READY_TOOLS.forEach((tool) => {
      counts[tool.category] += 1;
    });
    return counts;
  }, []);

  const sections = useMemo<CategorySectionData[]>(
    () =>
      CATEGORIES.map((meta) => {
        const tools = TOOLS.filter((tool) => tool.category === meta.id);
        return { meta, ready: tools.filter(isReady), soon: tools.filter((tool) => !isReady(tool)) };
      }).filter((section) => section.ready.length + section.soon.length > 0),
    [],
  );

  const activeTools = useMemo(() => {
    switch (view) {
      case 'featured':
        return FEATURED_TOOLS;
      case 'fun':
        return FUN_TOOLS;
      case 'favorites':
        return favoriteTools;
      case 'recent':
        return recent;
      default:
        return category ? TOOLS.filter((tool) => tool.category === category) : [];
    }
  }, [view, category, favoriteTools, recent]);

  const selectedSection = category
    ? sections.find((section) => section.meta.id === category)
    : undefined;

  useEffect(() => {
    const target = pendingScroll.current;
    pendingScroll.current = null;
    if (!target) return;
    const element = document.getElementById(target);
    if (element && typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [view, category]);

  const chooseView = (next: HomeView) => {
    setView(next);
    setCategory(null);
    setQuery('');
    pendingScroll.current = 'all-tools';
  };

  const chooseCategory = (next: ToolCategory) => {
    setView('all');
    setCategory(next);
    setQuery('');
    pendingScroll.current = `category-${next}`;
  };

  const chooseFilter = (next: CategoryFilter) => {
    setView('all');
    setCategory(next === 'all' ? null : next);
    pendingScroll.current = 'all-tools';
  };

  const clearSearch = () => {
    setQuery('');
    searchRef.current?.focus();
  };

  const onSearchChange = (event: ChangeEvent<HTMLInputElement>) => {
    setQuery(event.target.value);
  };

  const openRandomTool = () => {
    const picked = pickRandomTool(FUN_TOOLS);
    if (picked) navigate(`/tool/${picked.id}`);
  };

  const viewHeader = (() => {
    if (searching) {
      return { title: '搜索结果', description: `关键词 “${trimmedQuery}”` };
    }
    if (view === 'all' && category) {
      const meta = CATEGORIES.find((item) => item.id === category);
      return {
        title: meta?.name ?? '领域分类',
        description: meta?.description ?? '该领域下的全部工具',
      };
    }
    switch (view) {
      case 'featured':
        return { title: '精选推荐', description: '本期的旗舰与高完成度工具' };
      case 'fun':
        return { title: '有趣好玩', description: '创意与互动小玩具，随手来一把' };
      case 'favorites':
        return { title: '我的收藏', description: '你亲手留下的常用入口' };
      case 'recent':
        return { title: '最近使用', description: '继续上一次的进度' };
      default:
        return { title: '全部工具', description: '按 8 大领域分节，逐类探索' };
    }
  })();

  const headerCount = searching
    ? `${results.length} 项`
    : view === 'all' && category === null
      ? `${READY_TOOLS.length} 项已上线`
      : view === 'all' && category
        ? `${categoryCounts[category]} 项已上线`
        : `${activeTools.length} 项`;

  return (
    <div>
      {/* 紧凑首屏：左侧宣言 + 内嵌实时搜索，右侧旗舰 Bento 展柜 */}
      <section className="relative overflow-hidden border-b border-line">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-[radial-gradient(ellipse_at_top,var(--accent-soft),transparent_70%)] opacity-60"
        />
        <div className="relative mx-auto max-w-[1520px] px-5 pb-7 pt-7 sm:px-6 sm:pb-8 sm:pt-8">
          <div className="grid items-stretch gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] lg:gap-7">
            {/* 左侧主区 */}
            <div className="flex flex-col justify-center">
              <div className="flex flex-wrap items-start gap-2">
                <span className="inline-flex w-fit items-center gap-1.5 rounded-[var(--radius-pill)] border border-line bg-surface px-3 py-1.5 text-[11px] tracking-wide text-ink-soft shadow-[var(--rim-light)]">
                  <ShieldCheck size={13} strokeWidth={1.8} aria-hidden="true" />
                  本地优先 · 零上传 · 原画质
                </span>
                <HomeWeatherStrip />
              </div>
              <h1 className="mt-4 max-w-[600px] text-3xl font-semibold leading-[1.15] tracking-tight text-ink sm:text-[38px] xl:text-[42px]">
                把复杂的工具，
                <br className="hidden sm:block" />
                留在你的浏览器里。
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-soft">
                图片、文本、音视频与日常计算一站集齐。所有文件只在本地处理，即开即用，不做无谓上传。
              </p>

              <div className="relative mt-5 max-w-xl">
                <Search
                  size={17}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint"
                />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={onSearchChange}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape' && query) {
                      event.preventDefault();
                      clearSearch();
                    }
                  }}
                  placeholder="搜索工具、功能或拼音首字母…"
                  aria-label="快速搜索工具"
                  autoComplete="off"
                  spellCheck={false}
                  className="h-11 w-full rounded-[var(--radius-control)] border border-line bg-surface pl-10 pr-24 text-sm text-ink shadow-[var(--rim-light)] outline-none transition-natural placeholder:text-ink-faint focus:border-line-strong"
                />
                <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
                  {query && (
                    <button
                      type="button"
                      aria-label="清空搜索"
                      onClick={clearSearch}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] text-ink-faint transition-natural hover:bg-elevated hover:text-ink"
                    >
                      <X size={15} strokeWidth={1.8} aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label="打开命令面板"
                    title="打开全局命令面板（⌘K）"
                    onClick={() => setCommandOpen(true)}
                    className="inline-flex h-7 items-center rounded-[var(--radius-control)] border border-line bg-elevated px-2 font-mono text-[10px] tabular-nums text-ink-faint transition-natural hover:border-line-strong hover:text-ink"
                  >
                    ⌘K
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-ink-faint">热门：</span>
                {QUICK_TERMS.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onClick={() => setQuery(term)}
                    className="rounded-[var(--radius-pill)] border border-line bg-surface px-2.5 py-1 text-[11px] text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
                  >
                    {term}
                  </button>
                ))}
              </div>
            </div>

            {/* 右侧 Bento 展柜 */}
            <div className="grid grid-cols-2 gap-3">
              <Link
                to="/tool/exif-frame"
                onPointerMove={pointerGlowMove}
                onPointerLeave={pointerGlowLeave}
                className="pointer-glow group relative col-span-2 flex min-h-[164px] flex-col justify-between overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--rim-light)] transition-natural hover:border-line-strong hover:shadow-[var(--shadow-panel)] sm:p-5"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-line bg-elevated px-2 py-1 text-[10px] tracking-wide text-ink-soft">
                      <Sparkles size={11} strokeWidth={1.8} aria-hidden="true" />
                      旗舰工作台
                    </span>
                    <h2 className="mt-2.5 text-[19px] font-semibold tracking-tight text-ink">
                      EXIF 摄影外框水印
                    </h2>
                    <p className="mt-1.5 line-clamp-2 max-w-[320px] text-[11.5px] leading-relaxed text-ink-soft">
                      无损保留原图画质，自动生成极简画廊相框与拍摄参数水印
                    </p>
                  </div>
                  <div className="darkroom-canvas relative hidden h-[78px] w-[78px] shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-control)] border border-line sm:flex">
                    <span
                      aria-hidden="true"
                      className="absolute inset-2 rounded-[6px] border border-line"
                    />
                    <Camera
                      size={22}
                      strokeWidth={1.4}
                      aria-hidden="true"
                      className="text-[color:var(--frame-ink)]"
                    />
                    <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 font-mono text-[7px] tracking-[0.16em] text-[color:var(--frame-ink)] opacity-60">
                      f/1.8
                    </span>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] tracking-[0.12em] text-ink-faint">
                    RAW · EXIF · 1PX RIM LIGHT
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[11.5px] font-medium text-ink-soft transition-natural group-hover:text-accent">
                    进入工作台
                    <ArrowRight
                      size={13}
                      strokeWidth={1.8}
                      aria-hidden="true"
                      className="transition-natural group-hover:translate-x-0.5"
                    />
                  </span>
                </div>
              </Link>

              <button
                type="button"
                aria-label="手气不错 · 发现有趣"
                onClick={openRandomTool}
                onPointerMove={pointerGlowMove}
                onPointerLeave={pointerGlowLeave}
                className="pointer-glow group flex min-h-[122px] flex-col rounded-[var(--radius-card)] border border-line bg-surface p-3.5 text-left shadow-[var(--rim-light)] transition-natural hover:border-line-strong hover:shadow-[var(--shadow-panel)]"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] bg-elevated text-ink transition-natural group-hover:text-accent">
                  <Dices size={16} strokeWidth={1.8} aria-hidden="true" />
                </span>
                <span className="mt-2.5 text-[13px] font-semibold tracking-tight text-ink">
                  手气不错 · 发现有趣
                </span>
                <span className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink-soft">
                  随机打开一件创意小工具，让手气带路。
                </span>
                <span className="mt-auto flex items-center justify-between gap-2 pt-3 font-mono text-[10px] tracking-wide text-ink-faint">
                  {FUN_TOOLS.length} 件好玩工具
                  <ArrowUpRight
                    size={13}
                    strokeWidth={1.8}
                    aria-hidden="true"
                    className="transition-natural group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent"
                  />
                </span>
              </button>

              <Link
                to="/tool/data-backup"
                onPointerMove={pointerGlowMove}
                onPointerLeave={pointerGlowLeave}
                className="pointer-glow group flex min-h-[122px] flex-col rounded-[var(--radius-card)] border border-line bg-surface p-3.5 shadow-[var(--rim-light)] transition-natural hover:border-line-strong hover:shadow-[var(--shadow-panel)]"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] bg-elevated text-ink transition-natural group-hover:text-accent">
                    <DatabaseBackup size={16} strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] tracking-wide text-ink-faint">
                    <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-accent" />
                    纯本地 · 零上传
                  </span>
                </span>
                <span className="mt-2.5 flex items-baseline gap-1.5">
                  <span className="font-mono text-xl font-semibold tabular-nums tracking-tight text-ink">
                    {READY_TOOLS.length}
                  </span>
                  <span className="text-[11px] text-ink-faint">项已上线工具</span>
                </span>
                <span className="mt-auto flex items-center justify-between gap-2 pt-2 text-[11.5px] font-medium text-ink-soft transition-natural group-hover:text-accent">
                  离线就绪 · 数据备份
                  <ArrowUpRight
                    size={13}
                    strokeWidth={1.8}
                    aria-hidden="true"
                    className="transition-natural group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  />
                </span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 主体：左侧粘性目录 + 中间工具分节 + 宽屏右侧热闻/留言边栏 */}
      <div className="mx-auto max-w-[1520px] px-5 pb-16 pt-5 sm:px-6 sm:pt-6">
        <div className="lg:grid lg:grid-cols-[204px_minmax(0,1fr)_284px] lg:gap-6 xl:grid-cols-[220px_minmax(0,1fr)_304px] xl:gap-7">
          <HomeSidebar
            view={view}
            category={category}
            categoryCounts={categoryCounts}
            readyCount={READY_TOOLS.length}
            funCount={FUN_TOOLS.length}
            favoriteCount={favoriteTools.length}
            recentCount={recent.length}
            onSelectView={chooseView}
            onSelectCategory={chooseCategory}
          />

          <div className="min-w-0">
            <div className="mb-6 flex flex-col gap-4">
              <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                    <h2 className="text-base font-semibold tracking-tight text-ink">
                      {viewHeader.title}
                    </h2>
                    <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                      {headerCount}
                    </span>
                    <span className="hidden text-xs text-ink-faint sm:inline">
                      {viewHeader.description}
                    </span>
                  </div>
                </div>
                <FluidSegmented
                  ariaLabel="切换视图密度"
                  options={DENSITY_OPTIONS}
                  value={density}
                  onChange={setDensity}
                  layoutId="home-density"
                  compact
                  className="w-[164px] shrink-0"
                />
              </div>

              {!searching && view === 'all' && (
                <FluidSegmented
                  ariaLabel="按分类筛选工具"
                  options={CATEGORY_FILTER_OPTIONS}
                  value={category ?? 'all'}
                  onChange={chooseFilter}
                  layoutId="home-category"
                  compact
                  scrollable
                  className="hidden lg:flex lg:max-w-3xl"
                />
              )}
            </div>

            <section id="all-tools" className="scroll-mt-24">
              {searching ? (
                results.length > 0 ? (
                  <ToolGrid tools={results} density={density} />
                ) : (
                  <EmptyState
                    icon={<Search size={20} aria-hidden="true" />}
                    title="没有找到匹配的工具"
                    description="换个关键词试试，或按 ⌘K 打开全局命令面板。"
                  />
                )
              ) : view === 'all' ? (
                category === null ? (
                  <div>
                    {sections.map((section, index) => (
                      <div
                        key={section.meta.id}
                        className={index > 0 ? 'mt-8 border-t border-line pt-8' : ''}
                      >
                        <CategorySection section={section} density={density} />
                      </div>
                    ))}
                  </div>
                ) : selectedSection ? (
                  <CategorySection section={selectedSection} density={density} />
                ) : (
                  <EmptyState title="这个分类还没有工具" description="我们正在规划中，敬请期待。" />
                )
              ) : activeTools.length > 0 ? (
                <ToolGrid tools={activeTools} density={density} />
              ) : (
                <EmptyState
                  title={
                    view === 'favorites'
                      ? '还没有收藏任何工具'
                      : view === 'recent'
                        ? '还没有最近使用记录'
                        : '这个分类还没有工具'
                  }
                  description={
                    view === 'favorites'
                      ? '在任意工具卡片或工具页点击星标，即可在这里快速找回。'
                      : '我们正在规划中，敬请期待。'
                  }
                />
              )}
            </section>
          </div>

          {mobilePanel === null && <HomeRightRail />}
        </div>
      </div>

      <HomeMobileDock openPanel={mobilePanel} onOpenPanelChange={setMobilePanel} />
    </div>
  );
}
