import { CalendarDays, Grid2x2, Info } from 'lucide-react';
import { useMemo } from 'react';
import { EmptyState } from '../../shared/components/EmptyState';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { usePersistentState } from '../../shared/hooks/usePersistentState';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import { todayKey } from '../../shared/utils/dateKey';
import {
  DEFAULT_LIFE_SETTINGS,
  LIFE_GRID_STORAGE_KEY,
  LIFE_VIEWS,
  MAX_LIFE_YEARS,
  MIN_LIFE_YEARS,
  computeLifeStats,
  createLifeCells,
  elapsedCellsForStats,
  formatPercent,
  gridCellsForStats,
  percentForStats,
  sanitizeLifeSettings,
  type LifeSettings,
  type LifeStats,
  type LifeView,
} from './engine/life';

const FALLBACK: LifeSettings = DEFAULT_LIFE_SETTINGS;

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

function LifeGridCanvas({ stats, view }: { stats: LifeStats; view: LifeView }) {
  const total = gridCellsForStats(stats, view);
  const elapsed = elapsedCellsForStats(stats, view);
  const cells = useMemo(() => createLifeCells(total, elapsed), [total, elapsed]);
  const isWeek = view === 'week';
  const columns = isWeek ? 52 : 12;

  return (
    <div
      className="flex w-full flex-wrap gap-px"
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gap: isWeek ? '2px' : '4px',
      }}
      role="img"
      aria-label={`${stats.lifeYears} 年人生${isWeek ? '周' : '月'}网格：共 ${total} 格，已度过 ${elapsed} 格，剩余 ${total - elapsed} 格`}
    >
      {cells.map((state, index) => {
        const current = index === elapsed;
        return (
          <span
            key={index}
            className={`aspect-square rounded-[1px] ${
              state === 'elapsed' ? 'bg-accent' : 'bg-elevated'
            } ${current ? 'ring-1 ring-ink ring-offset-0' : ''}`}
            style={
              state === 'elapsed'
                ? { backgroundColor: 'var(--accent)', opacity: 1 }
                : { backgroundColor: 'var(--bg-elevated)' }
            }
            aria-hidden="true"
          />
        );
      })}
    </div>
  );
}

export default function LifeGrid() {
  const [settings, setSettings] = usePersistentState<LifeSettings>(
    LIFE_GRID_STORAGE_KEY,
    FALLBACK,
    sanitizeLifeSettings,
  );
  const today = todayKey();
  const stats = useMemo(
    () => computeLifeStats(settings.birthDate, settings.lifeYears, today),
    [settings.birthDate, settings.lifeYears, today],
  );
  const view = settings.view;
  const percent = percentForStats(stats, view);
  const elapsed = elapsedCellsForStats(stats, view);
  const total = gridCellsForStats(stats, view);

  const setView = (next: LifeView) => setSettings({ ...settings, view: next });

  return (
    <ToolLayout
      toolId="life-grid"
      title="人生小格"
      description="输入出生日期与预期寿命，用 4160 个周格或 960 个月格丈量已度过与剩余的人生"
      runtime="local"
      category="daily"
      icon="Grid2x2"
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="你的时间坐标">
          <label className="flex flex-col gap-1.5 text-[11px] text-ink-faint">
            出生日期
            <input
              type="date"
              value={settings.birthDate}
              max={today}
              onChange={(event) => setSettings({ ...settings, birthDate: event.target.value })}
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 font-mono text-[13px] tabular-nums text-ink outline-none transition-natural focus:border-accent"
            />
          </label>
          <Slider
            label={`预期寿命（${MIN_LIFE_YEARS}–${MAX_LIFE_YEARS} 岁）`}
            min={MIN_LIFE_YEARS}
            max={MAX_LIFE_YEARS}
            step={1}
            value={settings.lifeYears}
            onChange={(value) => setSettings({ ...settings, lifeYears: value })}
          />
          <div className="flex flex-col gap-1.5 text-[11px] text-ink-faint">
            网格视图
            <FluidSegmented
              layoutId="life-grid-view"
              ariaLabel="人生网格视图"
              options={LIFE_VIEWS}
              value={view}
              onChange={setView}
              compact
            />
          </div>
          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-faint">
            <Info size={13} strokeWidth={1.8} className="mt-0.5 shrink-0" />
            按 52 周/年与 12 月/年计算：{settings.lifeYears} 岁对应{' '}
            {settings.lifeYears * 52} 个周格 / {settings.lifeYears * 12} 个月格。设置自动保存在本机。
          </p>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {!settings.birthDate ? (
          <EmptyState
            icon={<CalendarDays size={28} strokeWidth={1.4} />}
            title="先填一下出生日期"
            description="输入出生日期后即可看到你已经度过了多少个星期、多少个月，以及余下的人生格子。所有计算只在这台设备上完成。"
          />
        ) : (
          <>
            <section className="surface-card rounded-[var(--radius-card)] p-4 sm:p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-ink-faint">
                    <Grid2x2 size={13} strokeWidth={1.8} />
                    {view === 'week' ? '周视图' : '月视图'} · 人生进度
                  </p>
                  <p className="mt-2 font-mono text-[44px] font-semibold leading-none tabular-nums tracking-tight text-ink">
                    {formatPercent(percent)}
                  </p>
                  <p className="mt-2 text-[12px] text-ink-soft">
                    已度过 {elapsed.toLocaleString('zh-CN')} / {total.toLocaleString('zh-CN')}{' '}
                    {view === 'week' ? '周' : '个月'}，剩余{' '}
                    {(total - elapsed).toLocaleString('zh-CN')} {view === 'week' ? '周' : '个月'}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-ink-faint">出生日期</p>
                  <p className="font-mono text-[13px] tabular-nums text-ink">{settings.birthDate}</p>
                  <p className="mt-1 text-[11px] text-ink-faint">
                    已走过 {stats.elapsedDays.toLocaleString('zh-CN')} 天
                  </p>
                </div>
              </div>

              <div className="mt-4 h-2 w-full overflow-hidden rounded-[var(--radius-pill)] bg-elevated">
                <div
                  className="h-full rounded-[var(--radius-pill)] bg-accent transition-natural"
                  style={{ width: `${Math.max(0, Math.min(100, percent * 100))}%` }}
                />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <StatCard label="当前年龄" value={String(stats.ageYears)} suffix="岁" />
                <StatCard
                  label={`已度过${view === 'week' ? '周' : '月'}`}
                  value={elapsed.toLocaleString('zh-CN')}
                />
                <StatCard
                  label={`剩余${view === 'week' ? '周' : '月'}`}
                  value={(total - elapsed).toLocaleString('zh-CN')}
                />
                <StatCard label="已过天数" value={stats.elapsedDays.toLocaleString('zh-CN')} suffix="天" />
              </div>
            </section>

            <section className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">
                  {stats.lifeYears} 年 = {total.toLocaleString('zh-CN')} 个
                  {view === 'week' ? '星期' : '月份'}
                </h2>
                <div className="flex items-center gap-3 text-[10px] text-ink-faint">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[1px] bg-accent" aria-hidden="true" />
                    已度过
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[1px] bg-elevated" aria-hidden="true" />
                    剩余
                  </span>
                </div>
              </div>
              <LifeGridCanvas stats={stats} view={view} />
              <p className="mt-3 text-[10px] leading-relaxed text-ink-faint">
                每一格代表一个{view === 'week' ? '星期（7 天）' : '月'}；从左上到右下按时间顺序排列，
                描边的一格是即将到来的一天。
              </p>
            </section>
          </>
        )}
      </div>
    </ToolLayout>
  );
}
