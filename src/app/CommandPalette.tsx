import { ArrowDown, ArrowUp, Clock, CornerDownLeft, Search, Sparkles, Star, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { searchTools } from '../registry/search';
import { TOOLS, getToolById } from '../registry/tools';
import type { ToolMeta } from '../registry/types';
import { RuntimeBadge } from '../shared/components/RuntimeBadge';
import { useAppStore } from '../shared/store';
import { Modal } from '../shared/ui';
import { ToolIcon } from '../shared/ui/ToolIcon';

type Item = { type: 'section'; label: string } | { type: 'tool'; tool: ToolMeta };

const isTool = (item: Item): item is { type: 'tool'; tool: ToolMeta } => item.type === 'tool';

export function CommandPalette() {
  const open = useAppStore((state) => state.commandOpen);
  const setCommandOpen = useAppStore((state) => state.setCommandOpen);
  const recentTools = useAppStore((state) => state.recentTools);
  const favorites = useAppStore((state) => state.favorites);
  const navigate = useNavigate();

  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const activeOptionRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const el = activeOptionRef.current;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [active, open]);

  const items = useMemo<Item[]>(() => {
    if (query.trim()) {
      const results = searchTools(query, TOOLS);
      if (results.length === 0) return [{ type: 'section', label: '没有匹配的工具' }];
      return [
        { type: 'section', label: `搜索结果 · ${results.length}` },
        ...results.map((tool): Item => ({ type: 'tool', tool })),
      ];
    }

    const result: Item[] = [];
    const shown = new Set<string>();
    const recent = recentTools.map(getToolById).filter((tool): tool is ToolMeta => Boolean(tool));
    if (recent.length > 0) {
      result.push({ type: 'section', label: '最近使用' });
      recent.forEach((tool) => {
        shown.add(tool.id);
        result.push({ type: 'tool', tool });
      });
    }

    const favs = favorites
      .map(getToolById)
      .filter((tool): tool is ToolMeta => tool !== undefined && !shown.has(tool.id));
    if (favs.length > 0) {
      result.push({ type: 'section', label: '我的收藏' });
      favs.forEach((tool) => {
        shown.add(tool.id);
        result.push({ type: 'tool', tool });
      });
    }

    const featured = TOOLS.filter((tool) => tool.featured && !shown.has(tool.id));
    if (featured.length > 0) {
      result.push({ type: 'section', label: '精选工具' });
      featured.forEach((tool) => {
        shown.add(tool.id);
        result.push({ type: 'tool', tool });
      });
    }

    const rest = TOOLS.filter((tool) => !shown.has(tool.id));
    if (rest.length > 0) {
      result.push({ type: 'section', label: '全部工具' });
      rest.forEach((tool) => result.push({ type: 'tool', tool }));
    }
    return result;
  }, [query, recentTools, favorites]);

  const toolItems = useMemo(() => items.filter(isTool), [items]);
  const activeIndexById = useMemo(
    () => new Map(toolItems.map((entry, index) => [entry.tool.id, index])),
    [toolItems],
  );

  const close = () => setCommandOpen(false);

  const select = (tool: ToolMeta) => {
    navigate(`/tool/${tool.id}`);
    close();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((current) => (toolItems.length ? (current + 1) % toolItems.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((current) =>
        toolItems.length ? (current - 1 + toolItems.length) % toolItems.length : 0,
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const selected = toolItems[active]?.tool;
      if (selected) select(selected);
    }
  };

  return (
    <Modal open={open} onClose={close} labelledBy="command-palette-title">
      <h2 id="command-palette-title" className="sr-only">
        全局工具搜索
      </h2>

      <div className="flex items-center gap-3 border-b border-line px-4 py-3.5">
        <Search size={18} strokeWidth={1.8} className="shrink-0 text-ink-faint" />
        <input
          ref={inputRef}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="搜索工具、功能或拼音首字母…"
          aria-label="搜索工具"
          className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-faint"
        />
        <button
          type="button"
          onClick={close}
          aria-label="关闭命令面板"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-faint transition-natural hover:bg-elevated hover:text-ink"
        >
          <X size={16} strokeWidth={1.8} />
        </button>
      </div>

      <div role="listbox" aria-label="工具列表" className="max-h-[52vh] overflow-y-auto p-2">
        {items.map((item, index) => {
          if (item.type === 'section') {
            const Icon = item.label.includes('最近')
              ? Clock
              : item.label.includes('收藏')
                ? Star
                : item.label.includes('精选')
                  ? Sparkles
                  : Search;
            return (
              <div
                key={`section-${index}`}
                className="flex items-center gap-1.5 px-3 pb-1.5 pt-3 text-[11px] font-medium tracking-wider text-ink-faint"
              >
                <Icon size={12} strokeWidth={1.8} />
                {item.label}
              </div>
            );
          }

          const activeIndex = activeIndexById.get(item.tool.id) ?? -1;
          const selected = activeIndex === active;
          const comingSoon = (item.tool.status ?? 'ready') === 'coming-soon';

          return (
            <button
              key={item.tool.id}
              ref={selected ? activeOptionRef : undefined}
              type="button"
              role="option"
              aria-selected={selected}
              onMouseEnter={() => setActive(activeIndex)}
              onClick={() => select(item.tool)}
              className={`flex w-full items-center gap-3 rounded-[var(--radius-control)] px-3 py-2.5 text-left transition-natural ${
                selected ? 'bg-elevated' : 'hover:bg-elevated/60'
              }`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-soft">
                <ToolIcon name={item.tool.icon} size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-ink">{item.tool.name}</span>
                <span className="block truncate text-xs text-ink-faint">{item.tool.description}</span>
              </span>
              {comingSoon ? (
                <span className="shrink-0 rounded-[var(--radius-pill)] border border-line px-2 py-1 text-[10px] text-ink-faint">
                  规划中
                </span>
              ) : (
                <RuntimeBadge runtime={item.tool.runtime} compact />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-4 border-t border-line px-4 py-2.5 font-mono text-[10px] text-ink-faint">
        <span className="inline-flex items-center gap-1">
          <ArrowUp size={11} /> <ArrowDown size={11} /> 移动
        </span>
        <span className="inline-flex items-center gap-1">
          <CornerDownLeft size={11} /> 打开
        </span>
        <span>Esc 关闭</span>
      </div>
    </Modal>
  );
}
