import {
  Archive,
  ArchiveRestore,
  CalendarDays,
  Check,
  Flame,
  Pencil,
  Plus,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { EmptyState } from '../../shared/components/EmptyState';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { usePersistentState } from '../../shared/hooks/usePersistentState';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { todayKey } from '../../shared/utils/dateKey';
import { createId } from '../../shared/utils/id';
import {
  HABIT_COLORS,
  HABIT_STORAGE_KEY,
  MAX_HABITS,
  addHabit,
  buildHeatmap,
  computeStreaks,
  completionRateLastDays,
  createEmptyHabitState,
  deleteHabit,
  isChecked,
  orderedHabits,
  sanitizeHabitState,
  setHabitArchived,
  toggleHabitDate,
  updateHabit,
  type Habit,
  type HabitState,
} from './engine/habit';

const FALLBACK: HabitState = createEmptyHabitState();

function ColorSwatches({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (color: string) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
      {HABIT_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          aria-label={`选择颜色 ${color}`}
          aria-pressed={value === color}
          onClick={() => onChange(color)}
          className={`h-5 w-5 rounded-full border transition-natural ${
            value === color ? 'border-ink ring-2 ring-accent/40' : 'border-line hover:scale-110'
          }`}
          style={{ backgroundColor: color }}
        />
      ))}
      <label
        className="ml-1 inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-line px-2 py-1 text-[10px] text-ink-faint"
        title="自定义颜色"
      >
        <input
          type="color"
          className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
          value={value}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
          aria-label={`${label}自定义颜色`}
        />
        自定义
      </label>
    </div>
  );
}

function StatCard({ label, value, suffix }: { label: string; value: string; suffix?: string }) {
  return (
    <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
      <p className="text-[10px] text-ink-faint">{label}</p>
      <p className="mt-0.5 font-mono text-[18px] font-semibold tabular-nums text-ink">
        {value}
        {suffix && <span className="ml-1 text-[10px] font-normal text-ink-faint">{suffix}</span>}
      </p>
    </div>
  );
}

export default function HabitTracker() {
  const [state, setState] = usePersistentState<HabitState>(
    HABIT_STORAGE_KEY,
    FALLBACK,
    sanitizeHabitState,
  );
  const [selectedId, setSelectedId] = useState('');
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState<string>(HABIT_COLORS[0]!);
  const [backfillDate, setBackfillDate] = useState(() => todayKey());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState<string>(HABIT_COLORS[0]!);
  const [heatRange, setHeatRange] = useState<'26' | '52'>('52');

  const today = todayKey();
  const ordered = useMemo(() => orderedHabits(state), [state]);
  const activeHabits = useMemo(() => ordered.filter((habit) => !habit.archived), [ordered]);
  const selected =
    state.habits.find((habit) => habit.id === selectedId) ?? activeHabits[0] ?? ordered[0];
  const dates = selected ? state.checkins[selected.id] ?? [] : [];
  const streaks = computeStreaks(dates, today);
  const heatmap = buildHeatmap(dates, today, Number(heatRange));
  const rate = completionRateLastDays(dates, today, 30);
  const totalDone = dates.length;

  const handleAdd = () => {
    const name = newName.trim();
    if (!name) return;
    const id = createId('habit');
    setState((previous) => addHabit(previous, name, newColor, today, id));
    setSelectedId(id);
    setNewName('');
  };

  const startEdit = (habit: Habit) => {
    setEditingId(habit.id);
    setEditName(habit.name);
    setEditColor(habit.color);
  };

  const saveEdit = (id: string) => {
    setState((previous) => updateHabit(previous, id, { name: editName, color: editColor }));
    setEditingId(null);
  };

  const toggleToday = (habitId: string) => {
    setState((previous) => toggleHabitDate(previous, habitId, today, today));
    setSelectedId(habitId);
  };

  return (
    <ToolLayout
      toolId="habit-tracker"
      title="习惯打卡与年度热力图"
      description="自定义习惯、每日一键打卡与补签，自动计算连胜、完成率与近 52 周热力图"
      runtime="local"
      category="daily"
      icon="ListChecks"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="新建习惯" hint={`${state.habits.length}/${MAX_HABITS}`}>
          <form
            className="flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              handleAdd();
            }}
          >
            <input
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              maxLength={40}
              placeholder="例如：每日步行 30 分钟"
              aria-label="习惯名称"
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-[13px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
            />
            <ColorSwatches value={newColor} onChange={setNewColor} label="新习惯颜色" />
            <Button type="submit" variant="primary" size="sm" icon={<Plus size={15} />} disabled={!newName.trim()}>
              添加习惯
            </Button>
          </form>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            数据只保存在本机浏览器；支持补签过去日期，今天结束前未打卡仍会保留昨天的连胜。
          </p>
        </PanelSection>

        <PanelSection title="习惯管理" hint={ordered.length > 0 ? `${ordered.length} 个` : undefined}>
          {ordered.length === 0 ? (
            <p className="text-[12px] leading-relaxed text-ink-faint">
              还没有习惯。先在左侧添加一个，开始记录第一天。
            </p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {ordered.map((habit) => {
                const editing = editingId === habit.id;
                return (
                  <li
                    key={habit.id}
                    className={`rounded-[var(--radius-control)] border px-2 py-2 transition-natural ${
                      selected?.id === habit.id ? 'border-accent/50 bg-accent-soft' : 'border-line bg-elevated'
                    }`}
                  >
                    {editing ? (
                      <div className="flex flex-col gap-1.5">
                        <input
                          value={editName}
                          onChange={(event) => setEditName(event.target.value)}
                          maxLength={40}
                          aria-label="编辑习惯名称"
                          className="h-8 rounded-[var(--radius-control)] border border-line bg-surface px-2 text-[12px] text-ink outline-none focus:border-accent"
                        />
                        <ColorSwatches value={editColor} onChange={setEditColor} label="编辑习惯颜色" />
                        <div className="flex gap-1.5">
                          <Button
                            size="sm"
                            variant="primary"
                            onClick={() => saveEdit(habit.id)}
                            disabled={!editName.trim()}
                          >
                            保存
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                            取消
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(habit.id);
                            if (!habit.archived) setBackfillDate(today);
                          }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          aria-label={`查看习惯 ${habit.name}`}
                        >
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: habit.color }}
                          />
                          <span
                            className={`truncate text-[12px] ${
                              habit.archived ? 'text-ink-faint line-through' : 'text-ink'
                            }`}
                          >
                            {habit.name}
                          </span>
                          {habit.archived && (
                            <span className="shrink-0 rounded-[var(--radius-pill)] border border-line px-1.5 py-0.5 text-[9px] text-ink-faint">
                              已归档
                            </span>
                          )}
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5">
                          <button
                            type="button"
                            aria-label={`编辑 ${habit.name}`}
                            onClick={() => startEdit(habit)}
                            className="flex h-6 w-6 items-center justify-center rounded text-ink-faint transition-natural hover:bg-surface hover:text-ink"
                          >
                            <Pencil size={12} />
                          </button>
                          <button
                            type="button"
                            aria-label={habit.archived ? `恢复 ${habit.name}` : `归档 ${habit.name}`}
                            onClick={() =>
                              setState((previous) => setHabitArchived(previous, habit.id, !habit.archived))
                            }
                            className="flex h-6 w-6 items-center justify-center rounded text-ink-faint transition-natural hover:bg-surface hover:text-ink"
                          >
                            {habit.archived ? <ArchiveRestore size={12} /> : <Archive size={12} />}
                          </button>
                          <button
                            type="button"
                            aria-label={`删除 ${habit.name}`}
                            onClick={() => {
                              if (!window.confirm(`删除习惯「${habit.name}」及其所有打卡记录？`)) return;
                              setState((previous) => deleteHabit(previous, habit.id));
                              if (selectedId === habit.id) setSelectedId('');
                            }}
                            className="flex h-6 w-6 items-center justify-center rounded text-ink-faint transition-natural hover:bg-surface hover:text-accent"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <section className="surface-card rounded-[var(--radius-card)] p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarDays size={15} strokeWidth={1.8} className="text-ink-faint" />
              <h2 className="text-[13px] font-semibold text-ink">今日习惯</h2>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">{today}</span>
            </div>
            <span className="font-mono text-[11px] tabular-nums text-ink-faint">
              {activeHabits.filter((habit) => isChecked(state, habit.id, today)).length}/
              {activeHabits.length} 已完成
            </span>
          </div>
          {activeHabits.length === 0 ? (
            <p className="text-[12px] leading-relaxed text-ink-faint">
              {state.habits.length === 0
                ? '在左侧创建第一个习惯后，这里会出现今天的打卡按钮。'
                : '所有习惯都已归档，可在左侧恢复任意习惯。'}
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {activeHabits.map((habit) => {
                const checked = isChecked(state, habit.id, today);
                return (
                  <button
                    key={habit.id}
                    type="button"
                    aria-pressed={checked}
                    onClick={() => toggleToday(habit.id)}
                    className={`flex items-center gap-2.5 rounded-[var(--radius-control)] border px-3 py-2.5 text-left transition-natural ${
                      checked
                        ? 'border-accent/50 bg-accent-soft'
                        : 'border-line bg-elevated hover:border-line-strong hover:bg-surface'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-natural ${
                        checked ? 'border-transparent text-accent-ink' : 'border-line-strong text-transparent'
                      }`}
                      style={checked ? { backgroundColor: habit.color } : undefined}
                    >
                      <Check size={14} strokeWidth={2.4} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-medium text-ink">{habit.name}</span>
                      <span className="block text-[10px] text-ink-faint">
                        {checked ? '今日已打卡' : '点击打卡'}
                      </span>
                    </span>
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: habit.color }}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {selected ? (
          <>
            <section className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: selected.color }}
                    />
                    <h2 className="truncate text-[15px] font-semibold text-ink">{selected.name}</h2>
                    {selected.archived && (
                      <span className="rounded-[var(--radius-pill)] border border-line px-1.5 py-0.5 text-[9px] text-ink-faint">
                        已归档
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-ink-faint">
                    自 {selected.createdAt} 开始记录 · 共打卡 {totalDone} 天
                  </p>
                </div>
                <Button
                  size="sm"
                  variant={isChecked(state, selected.id, today) ? 'secondary' : 'primary'}
                  icon={isChecked(state, selected.id, today) ? <X size={14} /> : <Check size={14} />}
                  onClick={() => toggleToday(selected.id)}
                >
                  {isChecked(state, selected.id, today) ? '取消今日打卡' : '今日打卡'}
                </Button>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatCard label="当前连胜" value={String(streaks.current)} suffix="天" />
                <StatCard label="最长连胜" value={String(streaks.longest)} suffix="天" />
                <StatCard label="近 30 天完成率" value={String(Math.round(rate * 100))} suffix="%" />
                <StatCard label="累计打卡" value={String(totalDone)} suffix="天" />
              </div>

              <div className="mt-3 flex flex-wrap items-end gap-2 rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
                <label className="flex flex-col gap-1 text-[10px] text-ink-faint">
                  补签日期
                  <input
                    type="date"
                    value={backfillDate}
                    max={today}
                    onChange={(event) => setBackfillDate(event.target.value)}
                    className="h-8 rounded-[var(--radius-control)] border border-line bg-surface px-2 font-mono text-[12px] tabular-nums text-ink outline-none focus:border-accent"
                  />
                </label>
                <Button
                  size="sm"
                  onClick={() => {
                    if (backfillDate) setState((previous) => toggleHabitDate(previous, selected.id, backfillDate, today));
                  }}
                  disabled={!backfillDate || backfillDate > today}
                >
                  {isChecked(state, selected.id, backfillDate) ? '取消该日打卡' : '补签该日'}
                </Button>
                <p className="text-[10px] leading-relaxed text-ink-faint">
                  可补签任意过去日期；未来日期不可打卡。
                </p>
              </div>
            </section>

            <section className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Flame size={15} strokeWidth={1.8} className="text-ink-faint" />
                  <h2 className="text-[13px] font-semibold text-ink">近 {heatRange} 周热力图</h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <FluidSegmented
                    layoutId="habit-heatmap-range"
                    ariaLabel="热力图时间范围"
                    options={[
                      { value: '26', label: '近半年' },
                      { value: '52', label: '近一年' },
                    ]}
                    value={heatRange}
                    onChange={setHeatRange}
                    compact
                    className="w-[150px]"
                  />
                  <span className="font-mono text-[10px] tabular-nums text-ink-faint">
                    {heatmap.doneCount} 次 · {heatmap.startKey} → {today}
                  </span>
                </div>
              </div>
              <div className="overflow-x-auto pb-1">
                <div className="flex gap-1">
                  <div className="flex flex-col justify-between py-[1px] text-[9px] leading-[10px] text-ink-faint">
                    <span>一</span>
                    <span>三</span>
                    <span>五</span>
                    <span>日</span>
                  </div>
                  <div
                    className="grid gap-[3px]"
                    style={{
                      gridTemplateRows: 'repeat(7, 10px)',
                      gridAutoFlow: 'column',
                      gridAutoColumns: '10px',
                    }}
                    aria-hidden="true"
                  >
                    {heatmap.weeks.flat().map((cell) => (
                      <span
                        key={cell.date}
                        title={`${cell.date}${cell.future ? ' · 未来' : cell.done ? ' · 已打卡' : ' · 未打卡'}`}
                        className="h-[10px] w-[10px] rounded-[2px] border"
                        style={{
                          backgroundColor: cell.done ? selected.color : 'var(--bg-elevated)',
                          borderColor: cell.done
                            ? selected.color
                            : cell.future
                              ? 'transparent'
                              : 'var(--border-subtle)',
                          opacity: cell.future ? 0.35 : 1,
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[10px] text-ink-faint">
                  <Target size={12} strokeWidth={1.8} />
                  每一列是一周，每一格是一天；颜色越深表示已打卡。
                </p>
                <p className="text-[10px] text-ink-faint">数据已自动保存到本机</p>
              </div>
            </section>
          </>
        ) : (
          <EmptyState
            icon={<CalendarDays size={28} strokeWidth={1.4} />}
            title="还没有可展示的习惯"
            description="在左侧新建设置名称与色标，然后点击「添加习惯」即可开始打卡。"
          />
        )}
      </div>
    </ToolLayout>
  );
}
