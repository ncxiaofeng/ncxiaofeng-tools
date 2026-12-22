import {
  CalendarDays,
  Hourglass,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState } from '../../shared/components/EmptyState';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { usePersistentState } from '../../shared/hooks/usePersistentState';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Switch } from '../../shared/ui/Switch';
import { parseDateKey, todayKey } from '../../shared/utils/dateKey';
import { createId } from '../../shared/utils/id';
import {
  ANNIVERSARY_CATEGORIES,
  ANNIVERSARY_STORAGE_KEY,
  MAX_ANNIVERSARIES,
  addAnniversary,
  createEmptyAnniversaryState,
  deleteAnniversary,
  resolveAnniversary,
  sanitizeAnniversaryState,
  sortAnniversaries,
  toggleAnniversaryPinned,
  updateAnniversary,
  type AnniversaryItem,
  type AnniversaryKind,
  type AnniversaryState,
} from './engine/anniversary';

const FALLBACK: AnniversaryState = createEmptyAnniversaryState();

const KIND_OPTIONS: readonly { value: AnniversaryKind; label: string }[] = [
  { value: 'count-up', label: '正数纪念日' },
  { value: 'count-down', label: '倒数日' },
];

function formatChineseDate(key: string): string {
  const parsed = parseDateKey(key);
  if (!parsed) return key;
  return `${parsed.getFullYear()} 年 ${parsed.getMonth() + 1} 月 ${parsed.getDate()} 日`;
}

interface FormState {
  title: string;
  date: string;
  kind: AnniversaryKind;
  recurring: boolean;
  pinned: boolean;
  category: string;
}

function emptyForm(): FormState {
  return {
    title: '',
    date: todayKey(),
    kind: 'count-up',
    recurring: false,
    pinned: false,
    category: '纪念',
  };
}

export default function AnniversaryDays() {
  const [state, setState] = usePersistentState<AnniversaryState>(
    ANNIVERSARY_STORAGE_KEY,
    FALLBACK,
    sanitizeAnniversaryState,
  );
  const [form, setForm] = useState<FormState>(() => emptyForm());
  const [editingId, setEditingId] = useState<string | null>(null);
  const today = todayKey();
  const sorted = useMemo(() => sortAnniversaries(state.items, today), [state.items, today]);

  const resetForm = () => {
    setForm(emptyForm());
    setEditingId(null);
  };

  const submit = () => {
    if (!form.title.trim()) return;
    if (editingId) {
      setState((previous) =>
        updateAnniversary(previous, editingId, {
          title: form.title,
          date: form.date,
          kind: form.kind,
          recurring: form.recurring,
          pinned: form.pinned,
          category: form.category,
        }),
      );
      resetForm();
      return;
    }
    const id = createId('anniversary');
    setState((previous) =>
      addAnniversary(
        previous,
        {
          title: form.title,
          date: form.date,
          kind: form.kind,
          recurring: form.recurring,
          pinned: form.pinned,
          category: form.category,
        },
        id,
      ),
    );
    setForm({ ...emptyForm(), category: form.category });
  };

  const startEdit = (item: AnniversaryItem) => {
    setForm({
      title: item.title,
      date: item.date,
      kind: item.kind,
      recurring: item.recurring,
      pinned: item.pinned,
      category: item.category,
    });
    setEditingId(item.id);
  };

  return (
    <ToolLayout
      toolId="anniversary-days"
      title="纪念日与倒数日"
      description="正数纪念日已过天数、倒数日剩余天数、每年循环自动计算下一次触发日，支持置顶与分类标签"
      runtime="local"
      category="daily"
      icon="Hourglass"
    >
      <div className="flex flex-col gap-5">
        <PanelSection
          title={editingId ? '编辑记录' : '新建记录'}
          hint={editingId ? '编辑中' : `${state.items.length}/${MAX_ANNIVERSARIES}`}
        >
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
              名称
              <input
                value={form.title}
                onChange={(event) => setForm({ ...form, title: event.target.value })}
                maxLength={30}
                placeholder="例如：我们在一起"
                className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-[13px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
              />
            </label>
            <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
              日期
              <input
                type="date"
                value={form.date}
                onChange={(event) => setForm({ ...form, date: event.target.value })}
                className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 font-mono text-[13px] tabular-nums text-ink outline-none focus:border-accent"
              />
            </label>
            <div className="flex flex-col gap-1 text-[11px] text-ink-faint">
              类型
              <FluidSegmented
                layoutId="anniversary-kind"
                ariaLabel="纪念日类型"
                options={KIND_OPTIONS}
                value={form.kind}
                onChange={(kind) => setForm({ ...form, kind })}
                compact
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[12px] text-ink-soft">
                <Repeat size={13} strokeWidth={1.8} />
                每年循环
              </span>
              <Switch
                checked={form.recurring}
                onChange={(recurring) => setForm({ ...form, recurring })}
                ariaLabel="每年循环"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] text-ink-soft">置顶显示</span>
              <Switch
                checked={form.pinned}
                onChange={(pinned) => setForm({ ...form, pinned })}
                ariaLabel="置顶显示"
              />
            </div>
            <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
              分类标签
              <input
                value={form.category}
                onChange={(event) => setForm({ ...form, category: event.target.value })}
                maxLength={12}
                list="anniversary-categories"
                placeholder="纪念"
                className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-[13px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
              />
              <datalist id="anniversary-categories">
                {ANNIVERSARY_CATEGORIES.map((category) => (
                  <option key={category} value={category} />
                ))}
              </datalist>
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ANNIVERSARY_CATEGORIES.map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => setForm({ ...form, category })}
                  aria-pressed={form.category === category}
                  className={`rounded-[var(--radius-pill)] border px-2 py-0.5 text-[10px] transition-natural ${
                    form.category === category
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-elevated text-ink-faint hover:text-ink'
                  }`}
                >
                  {category}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                icon={<Plus size={15} />}
                disabled={!form.title.trim() || !form.date}
              >
                {editingId ? '保存修改' : '添加记录'}
              </Button>
              {editingId && (
                <Button type="button" size="sm" variant="ghost" onClick={resetForm}>
                  取消
                </Button>
              )}
            </div>
          </form>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            每年循环遇到 2 月 29 日时，平年自动按 2 月 28 日计算，闰年恢复 2 月 29 日。
          </p>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {sorted.length === 0 ? (
          <EmptyState
            icon={<Hourglass size={28} strokeWidth={1.4} />}
            title="还没有纪念日"
            description="在左侧填写名称、日期与类型，记录你们的重要日子；支持每年循环、置顶与分类标签。"
          />
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 px-1">
              <p className="text-[11px] text-ink-faint">
                共 {sorted.length} 条 · 置顶优先 · 数据仅保存在本机
              </p>
              <p className="font-mono text-[11px] tabular-nums text-ink-faint">{today}</p>
            </div>
            <ul className="grid gap-3 sm:grid-cols-2">
              {sorted.map((item) => {
                const status = resolveAnniversary(item, today);
                const isToday = status.direction === 'today';
                return (
                  <li
                    key={item.id}
                    className={`surface-card relative overflow-hidden rounded-[var(--radius-card)] p-4 ${
                      isToday ? 'ring-1 ring-accent/40' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h2 className="truncate text-[14px] font-semibold text-ink">{item.title}</h2>
                          {item.pinned && (
                            <Pin size={12} strokeWidth={2} className="shrink-0 text-accent" aria-label="已置顶" />
                          )}
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-ink-faint">
                          <span>{formatChineseDate(item.date)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="rounded-[var(--radius-pill)] border border-line px-1.5 py-0.5">
                            {item.category}
                          </span>
                          {item.recurring && (
                            <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-elevated px-1.5 py-0.5">
                              <Repeat size={10} strokeWidth={1.8} />
                              每年循环
                            </span>
                          )}
                          <span>
                            {item.kind === 'count-up' ? '正数纪念日' : '倒数日'}
                          </span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          aria-label={item.pinned ? `取消置顶 ${item.title}` : `置顶 ${item.title}`}
                          onClick={() => setState((previous) => toggleAnniversaryPinned(previous, item.id))}
                          className="flex h-7 w-7 items-center justify-center rounded text-ink-faint transition-natural hover:bg-elevated hover:text-ink"
                        >
                          {item.pinned ? <PinOff size={13} /> : <Pin size={13} />}
                        </button>
                        <button
                          type="button"
                          aria-label={`编辑 ${item.title}`}
                          onClick={() => startEdit(item)}
                          className="flex h-7 w-7 items-center justify-center rounded text-ink-faint transition-natural hover:bg-elevated hover:text-ink"
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label={`删除 ${item.title}`}
                          onClick={() => {
                            if (!window.confirm(`删除「${item.title}」？`)) return;
                            setState((previous) => deleteAnniversary(previous, item.id));
                            if (editingId === item.id) resetForm();
                          }}
                          className="flex h-7 w-7 items-center justify-center rounded text-ink-faint transition-natural hover:bg-elevated hover:text-accent"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 flex items-end gap-2">
                      {isToday && status.direction === 'today' ? (
                        <span className="text-[26px] font-semibold leading-none tracking-tight text-accent">
                          就是今天
                        </span>
                      ) : (
                        <>
                          <span className="font-mono text-[38px] font-semibold leading-none tabular-nums tracking-tight text-ink">
                            {status.days}
                          </span>
                          <span className="pb-1 text-[12px] text-ink-soft">
                            {status.direction === 'since'
                              ? '天 · 已过'
                              : status.direction === 'past'
                                ? '天 · 已过去'
                                : '天 · 还有'}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-2 text-[11px] text-ink-soft">
                      {isToday
                        ? '今天就是这个日子，别忘了纪念一下。'
                        : item.recurring && status.nextDate
                          ? `下一次 ${formatChineseDate(status.nextDate)}（还有 ${status.untilNext ?? 0} 天）`
                          : status.direction === 'since'
                            ? item.recurring
                              ? '每年循环记录'
                              : `从 ${formatChineseDate(item.date)} 开始`
                            : status.direction === 'past'
                              ? `目标日 ${formatChineseDate(item.date)} 已过去`
                              : `目标日 ${formatChineseDate(item.date)}`}
                    </p>
                    <CalendarDays
                      size={64}
                      strokeWidth={1}
                      aria-hidden="true"
                      className="pointer-events-none absolute -bottom-3 -right-2 text-ink opacity-[0.05]"
                    />
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </ToolLayout>
  );
}
