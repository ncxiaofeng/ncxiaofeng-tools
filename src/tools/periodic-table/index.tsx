import { Search, X } from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import {
  CATEGORY_LABEL,
  ELEMENTS,
  ELEMENT_BY_SYMBOL,
  ELEMENT_CATEGORIES,
  getTablePosition,
  searchElements,
  type ChemicalElement,
  type ElementCategory,
} from './engine/elements';

type ViewMode = 'table' | 'list';

/** 仅用于内容可视化的分类色板，通过 color-mix 与明暗主题底色融合。 */
const CATEGORY_COLOR: Record<ElementCategory, string> = {
  'alkali-metal': '#e05d3b',
  'alkaline-earth-metal': '#d99a2b',
  'transition-metal': '#5b8def',
  'post-transition-metal': '#43a6a1',
  'metalloid': '#7f9f3b',
  'nonmetal': '#4f9e5a',
  'halogen': '#8a63d2',
  'noble-gas': '#c05b9a',
  'lanthanide': '#c98a5a',
  'actinide': '#9a6d52',
};

function categoryStyle(category: ElementCategory): CSSProperties {
  const color = CATEGORY_COLOR[category];
  return {
    backgroundColor: `color-mix(in srgb, ${color} 20%, var(--bg-surface))`,
    borderColor: `color-mix(in srgb, ${color} 42%, var(--border-subtle))`,
  };
}

function ElementCell({
  element,
  dimmed,
  highlighted,
  selected,
  onSelect,
}: {
  element: ChemicalElement;
  dimmed: boolean;
  highlighted: boolean;
  selected: boolean;
  onSelect: (element: ChemicalElement) => void;
}) {
  const position = getTablePosition(element);
  const gridRow = position.row >= 8 ? position.row + 1 : position.row;
  return (
    <button
      type="button"
      onClick={() => onSelect(element)}
      aria-label={`${element.nameZh} ${element.symbol} 原子序数 ${element.number}`}
      aria-pressed={selected}
      title={`${element.nameZh} · ${element.nameEn} · ${element.mass}`}
      className={`relative flex min-w-0 flex-col items-center justify-center rounded-[6px] border text-ink transition-natural hover:z-10 hover:scale-[1.06] hover:shadow-[var(--shadow-panel)] ${
        selected ? 'ring-2 ring-accent' : ''
      } ${highlighted ? 'ring-1 ring-accent/70' : ''}`}
      style={{
        gridColumn: position.column,
        gridRow,
        ...categoryStyle(element.category),
        opacity: dimmed ? 0.22 : 1,
      }}
    >
      <span className="absolute left-1 top-0.5 font-mono text-[8px] tabular-nums leading-none text-ink-faint">
        {element.number}
      </span>
      <span className="text-[14px] font-semibold leading-none">{element.symbol}</span>
      <span className="max-w-full truncate px-0.5 text-[9px] leading-tight text-ink-soft">
        {element.nameZh}
      </span>
    </button>
  );
}

/** WP-6：交互式化学元素周期表（118 元素离线数据 + 分类高亮 + 检索 + 详情）。 */
export default function PeriodicTable() {
  const [view, setView] = useState<ViewMode>('table');
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<ElementCategory | null>(null);
  const [selected, setSelected] = useState<ChemicalElement | null>(ELEMENT_BY_SYMBOL.get('Fe') ?? null);

  const matched = useMemo(() => searchElements(query), [query]);
  const matchedNumbers = useMemo(() => new Set(matched.map((element) => element.number)), [matched]);

  const filtered = useMemo(
    () =>
      ELEMENTS.filter(
        (element) =>
          matchedNumbers.has(element.number) &&
          (activeCategory === null || element.category === activeCategory),
      ),
    [activeCategory, matchedNumbers],
  );

  const categoryCounts = useMemo(() => {
    const counts = new Map<ElementCategory, number>();
    for (const element of ELEMENTS) {
      counts.set(element.category, (counts.get(element.category) ?? 0) + 1);
    }
    return counts;
  }, []);

  const selectCategory = (category: ElementCategory) => {
    setActiveCategory((previous) => (previous === category ? null : category));
  };

  return (
    <ToolLayout
      toolId="periodic-table"
      title="交互式化学元素周期表"
      description="118 种元素完整离线数据：标准 18 列周期表、分类高亮、即时检索与元素详情"
      runtime="local"
      category="learn"
      icon="FlaskConical"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="检索" hint={`${matched.length} / ${ELEMENTS.length}`}>
          <div className="relative">
            <Search
              size={14}
              strokeWidth={1.8}
              className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint"
            />
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              aria-label="搜索元素"
              placeholder="元素名 / 符号 / 英文 / 序数"
              className="h-9 w-full rounded-[var(--radius-control)] border border-line bg-elevated pl-8 pr-8 font-mono text-[12px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-line-strong"
            />
            {query && (
              <button
                type="button"
                aria-label="清空搜索"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-faint transition-natural hover:text-ink"
              >
                <X size={13} />
              </button>
            )}
          </div>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            支持中文名、元素符号、英文名与原子序数，例如「铁」「Fe」「iron」「26」。
          </p>
        </PanelSection>

        <PanelSection title="视图">
          <FluidSegmented
            layoutId="periodic-view"
            ariaLabel="元素视图"
            options={[
              { value: 'table', label: '周期表' },
              { value: 'list', label: '列表' },
            ]}
            value={view}
            onChange={setView}
          />
        </PanelSection>

        <PanelSection title="按分类高亮" hint={activeCategory ? CATEGORY_LABEL[activeCategory] : '全部'}>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              aria-pressed={activeCategory === null}
              onClick={() => setActiveCategory(null)}
              className={`flex items-center justify-between rounded-[var(--radius-control)] border px-2.5 py-1.5 text-left text-[12px] transition-natural ${
                activeCategory === null
                  ? 'border-accent bg-accent-soft text-ink'
                  : 'border-line text-ink-soft hover:border-line-strong hover:text-ink'
              }`}
            >
              <span>全部元素</span>
              <span className="font-mono tabular-nums text-[11px] text-ink-faint">118</span>
            </button>
            {ELEMENT_CATEGORIES.map((category) => {
              const color = CATEGORY_COLOR[category.id];
              const active = activeCategory === category.id;
              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => selectCategory(category.id)}
                  className={`flex items-center justify-between rounded-[var(--radius-control)] border px-2.5 py-1.5 text-left text-[12px] transition-natural ${
                    active
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line text-ink-soft hover:border-line-strong hover:text-ink'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: color }}
                    />
                    {category.label}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                    {categoryCounts.get(category.id) ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        {view === 'table' ? (
          <section className="surface-card min-w-0 rounded-[var(--radius-card)] p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-ink">标准 18 列周期表</h2>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                镧系 / 锕系独立成行 · 共 118 种
              </span>
            </div>
            <div className="overflow-x-auto pb-2">
              <div
                role="group"
                aria-label="化学元素周期表"
                className="grid min-w-[980px] gap-1"
                style={{
                  gridTemplateColumns: 'repeat(18, minmax(0, 1fr))',
                  gridTemplateRows: 'repeat(7, 54px) 10px 54px 54px',
                }}
              >
                <div
                  className="flex items-center justify-center rounded-[6px] border border-dashed border-line-strong text-center font-mono text-[9px] leading-tight text-ink-faint"
                  style={{ gridColumn: 3, gridRow: 6 }}
                >
                  57–71
                  <br />
                  镧系
                </div>
                <div
                  className="flex items-center justify-center rounded-[6px] border border-dashed border-line-strong text-center font-mono text-[9px] leading-tight text-ink-faint"
                  style={{ gridColumn: 3, gridRow: 7 }}
                >
                  89–103
                  <br />
                  锕系
                </div>
                {ELEMENTS.map((element) => (
                  <ElementCell
                    key={element.number}
                    element={element}
                    dimmed={
                      (activeCategory !== null && element.category !== activeCategory) ||
                      (query.trim().length > 0 && !matchedNumbers.has(element.number))
                    }
                    highlighted={query.trim().length > 0 && matchedNumbers.has(element.number)}
                    selected={selected?.number === element.number}
                    onSelect={setSelected}
                  />
                ))}
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {ELEMENT_CATEGORIES.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => selectCategory(category.id)}
                  className="inline-flex items-center gap-1.5 text-[10px] text-ink-faint transition-natural hover:text-ink"
                >
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: CATEGORY_COLOR[category.id] }}
                  />
                  {category.label}
                </button>
              ))}
            </div>
          </section>
        ) : (
          <section className="surface-card min-w-0 rounded-[var(--radius-card)] p-4">
            <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-[13px] font-semibold text-ink">元素列表</h2>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {filtered.length} 项
              </span>
            </div>
            {filtered.length === 0 ? (
              <div className="flex min-h-40 flex-col items-center justify-center text-center">
                <p className="text-[13px] text-ink-soft">没有匹配「{query}」的元素</p>
                <Button
                  size="sm"
                  className="mt-3"
                  onClick={() => {
                    setQuery('');
                    setActiveCategory(null);
                  }}
                >
                  清除筛选
                </Button>
              </div>
            ) : (
              <div className="grid gap-1.5 sm:grid-cols-2 xl:grid-cols-3">
                {filtered.map((element) => (
                  <button
                    key={element.number}
                    type="button"
                    onClick={() => setSelected(element)}
                    aria-pressed={selected?.number === element.number}
                    className={`flex items-center gap-2.5 rounded-[var(--radius-control)] border px-2.5 py-2 text-left transition-natural hover:border-line-strong ${
                      selected?.number === element.number ? 'ring-1 ring-accent' : ''
                    }`}
                    style={categoryStyle(element.category)}
                  >
                    <span className="flex h-9 w-9 shrink-0 flex-col items-center justify-center rounded-[6px] bg-surface/70">
                      <span className="font-mono text-[8px] leading-none text-ink-faint">
                        {element.number}
                      </span>
                      <span className="text-[13px] font-semibold leading-tight text-ink">
                        {element.symbol}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-medium text-ink">
                        {element.nameZh}
                        <span className="ml-1.5 font-normal text-ink-soft">{element.nameEn}</span>
                      </span>
                      <span className="block truncate text-[10px] text-ink-faint">
                        {CATEGORY_LABEL[element.category]} · 第 {element.period} 周期 · 第{' '}
                        {element.group} 族
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="surface-card rounded-[var(--radius-card)] p-4">
          {selected ? (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div
                className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-[var(--radius-card)] border"
                style={categoryStyle(selected.category)}
              >
                <span className="font-mono text-[10px] tabular-nums text-ink-soft">
                  {selected.number}
                </span>
                <span className="text-[34px] font-semibold leading-none text-ink">
                  {selected.symbol}
                </span>
                <span className="mt-1 text-[11px] text-ink-soft">{selected.nameZh}</span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-[14px] font-semibold text-ink">
                    {selected.nameZh}
                    <span className="ml-2 text-[12px] font-normal text-ink-soft">
                      {selected.nameEn}
                    </span>
                  </h2>
                  <span className="rounded-[var(--radius-pill)] border border-line bg-elevated px-2 py-0.5 text-[10px] text-ink-soft">
                    {CATEGORY_LABEL[selected.category]}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-[12px] sm:grid-cols-4">
                  <div>
                    <p className="text-[10px] text-ink-faint">原子序数</p>
                    <p className="font-mono tabular-nums text-ink">{selected.number}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-ink-faint">相对原子质量</p>
                    <p className="font-mono tabular-nums text-ink">{selected.mass}</p>
                  </div>
                  <div>
                    <p className="text-[10px] text-ink-faint">周期 / 族</p>
                    <p className="font-mono tabular-nums text-ink">
                      第 {selected.period} 周期 · 第 {selected.group} 族
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] text-ink-faint">区域</p>
                    <p className="text-ink">
                      {selected.category === 'lanthanide'
                        ? '镧系'
                        : selected.category === 'actinide'
                          ? '锕系'
                          : selected.category === 'transition-metal'
                            ? 'd 区'
                            : 's / p 区'}
                    </p>
                  </div>
                </div>
                <div className="mt-3 rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2">
                  <p className="text-[10px] text-ink-faint">电子排布式</p>
                  <p className="mt-0.5 break-all font-mono text-[12px] tabular-nums text-ink">
                    {selected.electronConfiguration}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-h-20 flex-col items-center justify-center text-center">
              <p className="text-[13px] text-ink-soft">点击任意元素查看详情</p>
              <p className="mt-1 text-[11px] text-ink-faint">
                118 种元素数据完全离线内置，支持中文名、英文名与符号检索
              </p>
            </div>
          )}
        </section>
      </div>
    </ToolLayout>
  );
}
