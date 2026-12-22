import { CalendarDays, MapPin, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import {
  getCalendarInfo,
  getSolarTerms,
  type CalendarInfo,
} from './engine/calendar';
import {
  PLATE_CODES,
  POPULAR_PLATES,
  PROVINCES,
  lookupPlate,
  searchPlates,
} from './engine/plates';

type Mode = 'plate' | 'calendar';

function formatDateInput(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function formatLunar(info: CalendarInfo['lunar']): string {
  const month = info.monthName || '农历';
  if (Number.isFinite(info.lunarDay)) {
    return `${month}${info.lunarDay}日`;
  }
  return '农历日期未知';
}

/** WP-6：车牌归属地、星座生肖与节气速查。 */
export default function ChineseCalendar() {
  const [mode, setMode] = useState<Mode>('plate');
  const [query, setQuery] = useState('');
  const [dateInput, setDateInput] = useState(() => formatDateInput(new Date()));

  const exact = useMemo(() => lookupPlate(query), [query]);
  const matched = useMemo(() => searchPlates(query), [query]);
  const suggestions = useMemo(() => {
    const exactCode = exact?.code;
    const rest = exactCode ? matched.filter((entry) => entry.code !== exactCode) : matched;
    return rest.slice(0, 30);
  }, [exact, matched]);

  const calendarResult = useMemo(() => {
    if (mode !== 'calendar') return { info: null as CalendarInfo | null, error: '', terms: [] };
    if (!dateInput) return { info: null as CalendarInfo | null, error: '请选择日期', terms: [] };
    const date = new Date(`${dateInput}T12:00:00`);
    if (Number.isNaN(date.getTime())) {
      return { info: null as CalendarInfo | null, error: '日期格式无效', terms: [] };
    }
    try {
      const info = getCalendarInfo(date);
      const year = Number(dateInput.slice(0, 4));
      return { info, error: '', terms: getSolarTerms(year) };
    } catch (cause) {
      return {
        info: null as CalendarInfo | null,
        error: cause instanceof Error ? cause.message : '日期无效',
        terms: [],
      };
    }
  }, [dateInput, mode]);

  return (
    <ToolLayout
      toolId="chinese-calendar"
      title="车牌归属地、星座生肖与农历速查"
      description="中国大陆 31 省市车牌代码即时查询，以及公历日期的星座、生肖、干支与二十四节气速查"
      runtime="local"
      category="query"
      icon="CalendarDays"
      headerActions={
        <span className="hidden font-mono text-[11px] tabular-nums text-ink-faint sm:inline">
          {PROVINCES.length} 省市 · {PLATE_CODES.length} 代码
        </span>
      }
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="查询模式">
          <FluidSegmented
            layoutId="chinese-calendar-mode"
            ariaLabel="查询模式"
            options={[
              { value: 'plate', label: '车牌归属地' },
              { value: 'calendar', label: '日期速查' },
            ]}
            value={mode}
            onChange={setMode}
          />
        </PanelSection>

        {mode === 'plate' ? (
          <>
            <PanelSection title="车牌检索" hint={`${matched.length} 个匹配`}>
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
                  aria-label="查询车牌归属地"
                  placeholder="输入 赣A / 粤B / 京A / 苏E"
                  className="h-9 w-full rounded-[var(--radius-control)] border border-line bg-elevated pl-8 pr-2.5 font-mono text-[12px] uppercase text-ink outline-none transition-natural placeholder:normal-case placeholder:text-ink-faint focus:border-line-strong"
                />
              </div>
              <p className="text-[11px] leading-relaxed text-ink-faint">
                支持大小写、空格与完整车牌号；也可输入省市名或城市名，例如「南昌」「江西」。
              </p>
              <div className="flex flex-wrap gap-1.5">
                {POPULAR_PLATES.map((plate) => (
                  <button
                    key={plate}
                    type="button"
                    onClick={() => setQuery(plate)}
                    className="rounded-[var(--radius-pill)] border border-line bg-elevated px-2.5 py-1 font-mono text-[11px] text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
                  >
                    {plate}
                  </button>
                ))}
              </div>
            </PanelSection>

            <PanelSection title="数据范围">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
                  <p className="text-[10px] text-ink-faint">省级行政区</p>
                  <p className="mt-0.5 font-mono text-[16px] font-semibold tabular-nums text-ink">
                    {PROVINCES.length}
                  </p>
                </div>
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
                  <p className="text-[10px] text-ink-faint">车牌代码</p>
                  <p className="mt-0.5 font-mono text-[16px] font-semibold tabular-nums text-ink">
                    {PLATE_CODES.length}
                  </p>
                </div>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-faint">
                直辖市覆盖主要发牌字母；其他省份内置各市 / 州 / 地区代码，冷门或历史代码可能随行政调整变化。
              </p>
            </PanelSection>
          </>
        ) : (
          <>
            <PanelSection title="选择公历日期">
              <input
                type="date"
                value={dateInput}
                min="1900-01-01"
                max="2100-12-31"
                aria-label="选择公历日期"
                onChange={(event) => setDateInput(event.target.value)}
                className="h-9 w-full rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 font-mono text-[12px] tabular-nums text-ink outline-none transition-natural focus:border-line-strong"
              />
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setDateInput(formatDateInput(new Date()))}>
                  回到今天
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setDateInput('2024-02-10')}>
                  示例：2024 春节
                </Button>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-faint">
                星座按公历日期计算；生肖与干支以农历春节为界；节气采用 1900–2100 年近似算法。
              </p>
            </PanelSection>
          </>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        {mode === 'plate' ? (
          <>
            {exact && (
              <section className="surface-card rounded-[var(--radius-card)] border-accent/30 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-wide text-ink-faint">车牌归属地</p>
                    <p className="mt-1 font-mono text-[30px] font-semibold leading-none tabular-nums text-ink">
                      {exact.code}
                    </p>
                    <p className="mt-2.5 flex items-center gap-1.5 text-[13px] font-medium text-ink">
                      <MapPin size={14} strokeWidth={1.8} className="text-accent" />
                      {exact.province} · {exact.city}
                    </p>
                    <p className="mt-1 text-[11px] text-ink-faint">
                      省份简称「{exact.abbr}」· 发牌字母「{exact.letter}」
                    </p>
                  </div>
                  <span className="rounded-[var(--radius-pill)] border border-accent/30 bg-accent-soft px-2.5 py-1 text-[11px] text-accent">
                    已匹配
                  </span>
                </div>
              </section>
            )}

            {query.trim() ? (
              matched.length === 0 ? (
                <section className="surface-card flex min-h-52 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong p-8 text-center">
                  <MapPin size={30} strokeWidth={1.4} className="text-ink-faint" />
                  <p className="mt-3 text-[13px] font-medium text-ink">没有匹配的车牌代码</p>
                  <p className="mt-1 text-[11px] text-ink-faint">
                    尝试输入「赣A」「粤B」「京A」或城市名称
                  </p>
                  <Button size="sm" className="mt-4" onClick={() => setQuery('')}>
                    清空搜索
                  </Button>
                </section>
              ) : suggestions.length > 0 ? (
                <section className="surface-card rounded-[var(--radius-card)] p-4">
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="text-[13px] font-semibold text-ink">
                      {exact ? '其他匹配代码' : '匹配结果'}
                    </h2>
                    <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                      {matched.length} 条{suggestions.length < matched.length ? ` · 显示前 ${suggestions.length} 条` : ''}
                    </span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {suggestions.map((entry) => (
                      <button
                        key={entry.code}
                        type="button"
                        onClick={() => setQuery(entry.code)}
                        className="flex items-center gap-3 rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 text-left transition-natural hover:border-line-strong"
                      >
                        <span className="shrink-0 font-mono text-[18px] font-semibold tabular-nums text-ink">
                          {entry.code}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] text-ink">{entry.province}</span>
                          <span className="block truncate text-[11px] text-ink-faint">{entry.city}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ) : null
            ) : (
              <section className="surface-card rounded-[var(--radius-card)] p-4">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-[13px] font-semibold text-ink">31 个省级行政区简称</h2>
                  <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                    点击任一省份查看代码
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                  {PROVINCES.map((province) => (
                    <button
                      key={province.abbreviation}
                      type="button"
                      onClick={() => setQuery(province.abbreviation)}
                      className="flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-2 text-left transition-natural hover:border-line-strong"
                    >
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-line bg-surface font-semibold text-ink">
                        {province.abbreviation}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[11px] text-ink">{province.name}</span>
                        <span className="block font-mono text-[10px] tabular-nums text-ink-faint">
                          {province.codes.length} 个代码
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        ) : (
          <>
            {calendarResult.error || !calendarResult.info ? (
              <section className="surface-card flex min-h-52 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong p-8 text-center">
                <CalendarDays size={30} strokeWidth={1.4} className="text-ink-faint" />
                <p className="mt-3 text-[13px] font-medium text-ink">
                  {calendarResult.error || '请选择有效日期'}
                </p>
              </section>
            ) : (
              <CalendarPanel info={calendarResult.info} terms={calendarResult.terms} />
            )}
          </>
        )}
      </div>
    </ToolLayout>
  );
}

function CalendarPanel({
  info,
  terms,
}: {
  info: CalendarInfo;
  terms: ReturnType<typeof getSolarTerms>;
}) {
  return (
    <>
      <section className="surface-card rounded-[var(--radius-card)] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] tabular-nums text-ink-faint">
              {info.date} · {info.weekday}
            </p>
            <p className="mt-1.5 text-[22px] font-semibold leading-tight tracking-tight text-ink">
              {info.lunar.yearName}年 · {formatLunar(info.lunar)}
            </p>
            <p className="mt-1 text-[12px] text-ink-soft">
              公历 {info.date}，农历 {info.lunar.monthName}
              {Number.isFinite(info.lunar.lunarDay) ? `${info.lunar.lunarDay}日` : ''}
            </p>
          </div>
          <span className="rounded-[var(--radius-pill)] border border-line bg-elevated px-3 py-1.5 text-[18px]">
            {info.zodiacSign.symbol}
          </span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Fact label="星座" value={info.zodiacSign.name} sub={info.zodiacSign.en} />
          <Fact label="生肖" value={info.zodiac} sub={`农历 ${info.lunar.lunarYear} 年`} />
          <Fact label="干支纪年" value={info.ganzhi} sub="以春节为界" />
          <Fact
            label="当前节气"
            value={info.currentSolarTerm.name}
            sub={`${info.currentSolarTerm.date} 起`}
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2">
          <span className="text-[11px] text-ink-faint">下一个节气</span>
          <span className="font-mono text-[12px] tabular-nums text-ink">
            {info.nextSolarTerm.name} · {info.nextSolarTerm.date}
          </span>
        </div>
      </section>

      <section className="surface-card rounded-[var(--radius-card)] p-4">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[13px] font-semibold text-ink">
            {info.date.slice(0, 4)} 年二十四节气
          </h2>
          <span className="font-mono text-[11px] text-ink-faint">当前节气高亮</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-4">
          {terms.map((term) => {
            const active = term.name === info.currentSolarTerm.name;
            return (
              <div
                key={term.index}
                className={`flex items-center justify-between rounded-[var(--radius-control)] border px-2.5 py-1.5 text-[11px] ${
                  active ? 'border-accent bg-accent-soft text-ink' : 'border-line bg-elevated text-ink-soft'
                }`}
              >
                <span>{term.name}</span>
                <span className="font-mono tabular-nums text-[10px] text-ink-faint">{term.date.slice(5)}</span>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}

function Fact({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2.5">
      <p className="text-[10px] text-ink-faint">{label}</p>
      <p className="mt-0.5 text-[16px] font-semibold text-ink">{value}</p>
      <p className="mt-0.5 truncate font-mono text-[10px] text-ink-faint">{sub}</p>
    </div>
  );
}
