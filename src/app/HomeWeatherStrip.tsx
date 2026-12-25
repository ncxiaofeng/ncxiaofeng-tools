import {
  ChevronDown,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  HelpCircle,
  Loader2,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Sun,
  Thermometer,
  Wind,
} from 'lucide-react';
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  describeWmo,
  fetchWeatherForCity,
  formatClock,
  formatDayLabel,
  roundTemperature,
  type WeatherData,
  type WeatherIconKey,
} from '../tools/weather-query/engine/weather';

/** 首页天气胶囊使用的城市持久化键，与天气工具共享。 */
export const HOME_WEATHER_CITY_KEY = 'fengtools:weather-city';

const DEFAULT_CITY = '北京';
const HOT_CITIES = ['北京', '上海', '广州', '深圳', '杭州', '成都', '南昌', '东京'] as const;

const WEATHER_ICONS: Record<WeatherIconKey, typeof Sun> = {
  sun: Sun,
  moon: Moon,
  'cloud-sun': CloudSun,
  cloud: Cloud,
  fog: CloudFog,
  drizzle: CloudDrizzle,
  rain: CloudRain,
  snow: CloudSnow,
  thunder: CloudLightning,
  unknown: HelpCircle,
};

function WeatherGlyph({
  code,
  isDay = true,
  size = 14,
}: {
  code: number;
  isDay?: boolean;
  size?: number;
}) {
  if (code === 0 && !isDay) {
    return <Moon size={size} strokeWidth={1.8} aria-hidden="true" />;
  }
  const { icon } = describeWmo(code);
  const Icon = WEATHER_ICONS[icon] ?? HelpCircle;
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" />;
}

function readStoredCity(): string {
  try {
    const stored = window.localStorage.getItem(HOME_WEATHER_CITY_KEY);
    if (stored && stored.trim()) return stored.trim();
  } catch {
    // localStorage 不可用（隐私模式等）时回退默认城市。
  }
  return DEFAULT_CITY;
}

function persistCity(city: string) {
  try {
    window.localStorage.setItem(HOME_WEATHER_CITY_KEY, city);
  } catch {
    // 持久化失败不影响本次查询。
  }
}

/**
 * 首页天气只走同源边缘接口，绝不在首屏自动向第三方天气源发起跨域请求；
 * 边缘接口不可用时静默降级为「天气查询」胶囊，完整工具页仍保留直连兜底。
 */
function homeWeatherFetcher(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  if (!raw.startsWith('/api/weather') || typeof fetch !== 'function') {
    return Promise.reject(new Error('weather edge endpoint unavailable'));
  }
  return fetch(input, init);
}

export function HomeWeatherStrip() {
  const [city, setCity] = useState(readStoredCity);
  const [query, setQuery] = useState(city);
  const [data, setData] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const requestId = useRef(0);
  const panelId = useId();

  useEffect(() => {
    const seq = ++requestId.current;
    let active = true;
    setLoading(true);
    setFailed(false);
    setData(null);

    fetchWeatherForCity(city, homeWeatherFetcher)
      .then((result) => {
        if (!active || seq !== requestId.current) return;
        setData(result.data);
      })
      .catch(() => {
        if (!active || seq !== requestId.current) return;
        setData(null);
        setFailed(true);
      })
      .finally(() => {
        if (active && seq === requestId.current) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [city, reloadTick]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  const chooseCity = useCallback(
    (raw: string) => {
      const next = raw.trim();
      if (!next) return;
      persistCity(next);
      setQuery(next);
      if (next === city) {
        setReloadTick((tick) => tick + 1);
      } else {
        setCity(next);
      }
    },
    [city],
  );

  const submitCity = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    chooseCity(query);
  };

  const info = data ? describeWmo(data.current.weatherCode) : null;
  const temperature = data ? roundTemperature(data.current.temperature) : null;
  const unit = data?.units.temperature ?? '°C';
  const displayCity = data?.location.name?.trim() || city;

  const triggerLabel = loading
    ? `天气胶囊：${city} 天气加载中，点击${open ? '收起' : '展开'}查询`
    : data && info
      ? `天气胶囊：${displayCity} ${temperature}${unit} ${info.label}，点击${open ? '收起' : '展开'}查询`
      : `天气查询：点击${open ? '收起' : '展开'}城市搜索`;

  return (
    <div ref={containerRef} className="relative inline-flex max-w-full flex-col items-start">
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={triggerLabel}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-7 max-w-full items-center gap-1.5 rounded-[var(--radius-pill)] border border-line bg-surface/85 px-2.5 text-[11px] leading-none text-ink-soft shadow-[var(--rim-light)] backdrop-blur transition-natural hover:border-line-strong hover:text-ink"
      >
        {data && info ? (
          <>
            <span className="inline-flex shrink-0 items-center text-accent">
              <WeatherGlyph
                code={data.current.weatherCode}
                isDay={data.current.isDay}
                size={14}
              />
            </span>
            <span className="truncate font-medium text-ink">{displayCity}</span>
            <span className="shrink-0 font-mono text-[12px] font-semibold tabular-nums text-ink">
              {temperature}
              {unit}
            </span>
            <span className="min-w-0 truncate text-ink-faint">{info.label}</span>
            <ChevronDown
              size={12}
              strokeWidth={1.8}
              aria-hidden="true"
              className={`shrink-0 text-ink-faint transition-natural ${open ? 'rotate-180' : ''}`}
            />
          </>
        ) : loading ? (
          <>
            <Loader2 size={13} strokeWidth={1.8} aria-hidden="true" className="shrink-0 animate-spin text-accent" />
            <span className="truncate">{city}</span>
            <span className="hidden text-ink-faint min-[380px]:inline">天气加载中…</span>
            <ChevronDown
              size={12}
              strokeWidth={1.8}
              aria-hidden="true"
              className={`shrink-0 text-ink-faint transition-natural ${open ? 'rotate-180' : ''}`}
            />
          </>
        ) : (
          <>
            <CloudSun size={13} strokeWidth={1.8} aria-hidden="true" className="shrink-0 text-accent" />
            <span>天气查询</span>
            <ChevronDown
              size={12}
              strokeWidth={1.8}
              aria-hidden="true"
              className={`shrink-0 text-ink-faint transition-natural ${open ? 'rotate-180' : ''}`}
            />
          </>
        )}
      </button>

      {open && (
        <div
          id={panelId}
          role="region"
          aria-label="天气快捷查询"
          className="glass absolute left-0 top-full z-40 mt-2 w-[min(calc(100vw-2.5rem),360px)] rounded-[var(--radius-card)] border border-line p-3 shadow-[var(--rim-light),var(--shadow-popover)]"
        >
          <form onSubmit={submitCity} className="flex items-center gap-1.5">
            <div className="relative min-w-0 flex-1">
              <MapPin
                size={13}
                strokeWidth={1.8}
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-faint"
              />
              <input
                value={query}
                aria-label="城市搜索"
                placeholder="输入城市，如 南昌 / Tokyo"
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setQuery(event.target.value)}
                className="h-8 w-full rounded-[var(--radius-control)] border border-line bg-elevated pl-7 pr-2 text-[12px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-line-strong"
              />
            </div>
            <button
              type="submit"
              aria-label="查询城市天气"
              disabled={!query.trim() || loading}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[var(--radius-control)] border border-line bg-surface px-2.5 text-[11.5px] font-medium text-ink-soft shadow-[var(--rim-light)] transition-natural hover:border-line-strong hover:text-ink disabled:pointer-events-none disabled:opacity-50"
            >
              <Search size={12} strokeWidth={1.8} aria-hidden="true" />
              查询
            </button>
          </form>

          <div role="group" aria-label="热门城市" className="mt-2 flex flex-wrap gap-1">
            {HOT_CITIES.map((item) => {
              const active = item === city;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => chooseCity(item)}
                  className={`rounded-[var(--radius-pill)] border px-2 py-0.5 text-[11px] leading-4 transition-natural ${
                    active
                      ? 'border-accent/40 bg-accent-soft text-accent'
                      : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="mt-3 flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-elevated/60 px-2.5 py-2 text-[11px] text-ink-faint">
              <Loader2 size={13} strokeWidth={1.8} aria-hidden="true" className="animate-spin" />
              正在获取 {city} 的天气…
            </div>
          ) : data && info ? (
            <>
              <div className="mt-3 flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-line bg-elevated text-accent">
                  <WeatherGlyph
                    code={data.current.weatherCode}
                    isDay={data.current.isDay}
                    size={19}
                  />
                </span>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-baseline gap-x-1.5 text-[12px] text-ink-soft">
                    <span className="font-medium text-ink">{info.label}</span>
                    <span className="font-mono text-[13px] font-semibold tabular-nums text-ink">
                      {temperature}
                      {unit}
                    </span>
                  </p>
                  <p className="truncate text-[10.5px] text-ink-faint">
                    {[data.location.name, data.location.admin1, data.location.country]
                      .filter((part, index, list) => Boolean(part) && list.indexOf(part) === index)
                      .join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="刷新天气"
                  title="刷新天气"
                  onClick={() => setReloadTick((tick) => tick + 1)}
                  className="ml-auto inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
                >
                  <RefreshCw size={12} strokeWidth={1.8} aria-hidden="true" />
                </button>
              </div>

              <dl className="mt-2.5 grid grid-cols-3 gap-1.5">
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 px-2 py-1.5">
                  <dt className="flex items-center gap-1 text-[10px] text-ink-faint">
                    <Thermometer size={11} strokeWidth={1.8} aria-hidden="true" />
                    体感
                  </dt>
                  <dd className="mt-0.5 font-mono text-[12px] font-semibold tabular-nums text-ink">
                    {roundTemperature(data.current.apparentTemperature)}
                    {unit}
                  </dd>
                </div>
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 px-2 py-1.5">
                  <dt className="flex items-center gap-1 text-[10px] text-ink-faint">
                    <Droplets size={11} strokeWidth={1.8} aria-hidden="true" />
                    湿度
                  </dt>
                  <dd className="mt-0.5 font-mono text-[12px] font-semibold tabular-nums text-ink">
                    {Math.round(data.current.humidity)}%
                  </dd>
                </div>
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 px-2 py-1.5">
                  <dt className="flex items-center gap-1 text-[10px] text-ink-faint">
                    <Wind size={11} strokeWidth={1.8} aria-hidden="true" />
                    风速
                  </dt>
                  <dd className="mt-0.5 font-mono text-[12px] font-semibold tabular-nums text-ink">
                    {Math.round(data.current.windSpeed)}
                    <span className="ml-0.5 text-[9px] font-normal text-ink-faint">
                      {data.units.windSpeed}
                    </span>
                  </dd>
                </div>
              </dl>

              {data.daily.length > 0 && (
                <>
                  <p className="mt-3 text-[10px] font-medium tracking-wide text-ink-faint">
                    未来 3 天
                  </p>
                  <ul
                    aria-label="未来 3 天天气简报"
                    className="mt-1 flex flex-col divide-y divide-[var(--border-subtle)] border-t border-line"
                  >
                  {data.daily.slice(0, 3).map((day, index) => (
                    <li key={day.date} className="flex items-center gap-2 py-1.5">
                      <span className="w-8 shrink-0 text-[11px] font-medium text-ink">
                        {formatDayLabel(day.date, index)}
                      </span>
                      <span className="shrink-0 text-ink-soft">
                        <WeatherGlyph code={day.weatherCode} size={14} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[11px] text-ink-soft">
                        {describeWmo(day.weatherCode).label}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink">
                        {roundTemperature(day.min)}° / {roundTemperature(day.max)}°
                      </span>
                    </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-elevated/60 px-2.5 py-2">
              <p className="text-[11px] leading-relaxed text-ink-soft">
                天气数据暂时不可用，可搜索城市重试，或打开完整天气工具。
              </p>
              <button
                type="button"
                aria-label="重试天气查询"
                onClick={() => setReloadTick((tick) => tick + 1)}
                className="inline-flex h-7 shrink-0 items-center rounded-[var(--radius-control)] border border-line bg-surface px-2 text-[11px] text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
              >
                重试
              </button>
            </div>
          )}

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
            <span className="font-mono text-[10px] tabular-nums text-ink-faint">
              {data ? `更新于 ${formatClock(data.updatedAt)}` : failed ? '离线降级' : ''}
            </span>
            <Link
              to="/tool/weather-query"
              className="shrink-0 text-[11px] font-medium text-ink-soft transition-natural hover:text-accent"
            >
              查看完整 7 日预报 →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
