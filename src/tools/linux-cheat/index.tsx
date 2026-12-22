import { Check, Copy, Search, Terminal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { copyText } from '../../shared/utils/clipboard';
import {
  COMMANDS,
  COMMAND_GROUPS,
  searchCommands,
  type CheatCommand,
  type CommandGroup,
} from './engine/commands';

type GroupFilter = CommandGroup | 'all';

const ALL_GROUPS: readonly { value: GroupFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  ...COMMAND_GROUPS.map((group) => ({ value: group.id as GroupFilter, label: group.label })),
];

export default function LinuxCheat() {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<GroupFilter>('all');
  const [category, setCategory] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const groupCommands = useMemo(
    () => (group === 'all' ? COMMANDS : COMMANDS.filter((entry) => entry.group === group)),
    [group],
  );
  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const entry of groupCommands) {
      counts.set(entry.category, (counts.get(entry.category) ?? 0) + 1);
    }
    return counts;
  }, [groupCommands]);

  const results = useMemo(() => {
    const matched = searchCommands(query, group);
    return category ? matched.filter((entry) => entry.category === category) : matched;
  }, [category, group, query]);

  const copy = async (key: string, value: string) => {
    if (await copyText(value)) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((previous) => (previous === key ? null : previous)), 1400);
    }
  };

  const changeGroup = (next: GroupFilter) => {
    setGroup(next);
    setCategory(null);
  };

  return (
    <ToolLayout
      toolId="linux-cheat"
      title="Linux & Git 常用命令速查"
      description="74 条高频 Shell / Git / Docker 命令离线手册：分类筛选、中英文即时检索与示例一键复制"
      runtime="local"
      category="query"
      icon="Terminal"
      headerActions={
        <span className="hidden font-mono text-[11px] tabular-nums text-ink-faint sm:inline">
          {results.length} / {COMMANDS.length}
        </span>
      }
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="即时检索" hint={`${results.length} 条`}>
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
              aria-label="搜索命令"
              placeholder="搜索命令 / 中文说明 / 参数"
              className="h-9 w-full rounded-[var(--radius-control)] border border-line bg-elevated pl-8 pr-2.5 font-mono text-[12px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-line-strong"
            />
          </div>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            支持中文与英文混合检索，例如「docker compose」「git 提交」「权限」；点击代码块右侧按钮即可复制。
          </p>
        </PanelSection>

        <PanelSection title="命令分组">
          <FluidSegmented
            layoutId="linux-cheat-group"
            ariaLabel="命令分组"
            options={ALL_GROUPS}
            value={group}
            onChange={changeGroup}
            compact
          />
        </PanelSection>

        <PanelSection title="分类">
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              aria-pressed={category === null}
              onClick={() => setCategory(null)}
              className={`flex items-center justify-between rounded-[var(--radius-control)] border px-2.5 py-1.5 text-left text-[12px] transition-natural ${
                category === null
                  ? 'border-accent bg-accent-soft text-ink'
                  : 'border-line text-ink-soft hover:border-line-strong hover:text-ink'
              }`}
            >
              <span>全部分类</span>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {groupCommands.length}
              </span>
            </button>
            {[...categoryCounts.entries()].map(([name, count]) => (
              <button
                key={name}
                type="button"
                aria-pressed={category === name}
                onClick={() => setCategory((previous) => (previous === name ? null : name))}
                className={`flex items-center justify-between rounded-[var(--radius-control)] border px-2.5 py-1.5 text-left text-[12px] transition-natural ${
                  category === name
                    ? 'border-accent bg-accent-soft text-ink'
                    : 'border-line text-ink-soft hover:border-line-strong hover:text-ink'
                }`}
              >
                <span>{name}</span>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">{count}</span>
              </button>
            ))}
          </div>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {results.length === 0 ? (
          <div className="surface-card flex min-h-64 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong p-8 text-center">
            <Terminal size={30} strokeWidth={1.4} className="text-ink-faint" />
            <p className="mt-4 text-[13px] font-medium text-ink">没有匹配的命令</p>
            <p className="mt-1 text-[11px] text-ink-faint">试试更短的关键词，或切换命令分组</p>
            <Button
              size="sm"
              className="mt-4"
              onClick={() => {
                setQuery('');
                setCategory(null);
                setGroup('all');
              }}
            >
              清除筛选
            </Button>
          </div>
        ) : (
          results.map((entry) => (
            <CommandCard
              key={entry.id}
              entry={entry}
              copiedKey={copiedKey}
              onCopy={(key, value) => void copy(key, value)}
            />
          ))
        )}
      </div>
    </ToolLayout>
  );
}

function CommandCard({
  entry,
  copiedKey,
  onCopy,
}: {
  entry: CheatCommand;
  copiedKey: string | null;
  onCopy: (key: string, value: string) => void;
}) {
  return (
    <article className="surface-card min-w-0 rounded-[var(--radius-card)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[13px] font-semibold text-ink">{entry.title}</h2>
            <span className="rounded-[var(--radius-pill)] border border-line bg-elevated px-2 py-0.5 text-[10px] text-ink-soft">
              {entry.category}
            </span>
          </div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-ink-soft">{entry.description}</p>
        </div>
        <span className="shrink-0 font-mono text-[10px] uppercase tracking-wide text-ink-faint">
          {entry.group}
        </span>
      </div>

      <div className="mt-3 flex items-start gap-2">
        <pre className="min-w-0 flex-1 overflow-x-auto rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 font-mono text-[12px] leading-relaxed text-ink">
          <code>{entry.command}</code>
        </pre>
        <button
          type="button"
          aria-label={`复制命令 ${entry.title}`}
          onClick={() => onCopy(`cmd:${entry.id}`, entry.command)}
          className="mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
        >
          {copiedKey === `cmd:${entry.id}` ? (
            <Check size={14} className="text-accent" />
          ) : (
            <Copy size={14} />
          )}
        </button>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {entry.flags.map((flag) => (
          <span
            key={flag}
            className="rounded-[var(--radius-pill)] border border-line bg-elevated px-2 py-0.5 font-mono text-[10px] text-ink-soft"
          >
            {flag}
          </span>
        ))}
      </div>

      <div className="mt-3">
        <p className="text-[10px] uppercase tracking-wide text-ink-faint">可复制示例</p>
        <div className="mt-1.5 flex flex-col gap-1.5">
          {entry.examples.map((example, index) => {
            const key = `ex:${entry.id}:${index}`;
            return (
              <div key={key} className="flex items-center gap-2">
                <code className="min-w-0 flex-1 overflow-x-auto rounded-[6px] bg-elevated px-2.5 py-1.5 font-mono text-[11px] text-ink">
                  {example}
                </code>
                <button
                  type="button"
                  aria-label={`复制示例 ${example}`}
                  onClick={() => onCopy(key, example)}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-line bg-surface text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
                >
                  {copiedKey === key ? (
                    <Check size={12} className="text-accent" />
                  ) : (
                    <Copy size={12} />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </article>
  );
}
