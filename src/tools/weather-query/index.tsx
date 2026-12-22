import {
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
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented, type FluidSegmentedOption } from '../../shared/ui/FluidSegmented';
import {
  describeWmo,
  fetchWeatherForCity,
  formatClock,
  formatDateShort,
  formatDayLabel,
  formatHourLabel,
  roundTemperature,
  type WeatherData,
  type WeatherIconKey,
} from './engine/weather';

const HOT_CITIES = ['北京', '上海', '广州', '深圳', '杭州', '成都', '南昌', '东京'] as const;

type ViewMode = 'hourly' | 'daily';

const VIEW_OPTIONS: readonly FluidSegmentedOption<ViewMode>[] = [
  { value: 'hourly', label: '24 小时趋势' },
  { value: 'daily', label: '7 天预报' },
];

function WeatherGlyph({
  code,
  isDay = true,
  size = 20,
}: {
  code: number;
  isDay?: boolean;
  size?: number;
}) {
  const { icon } = describeWmo(code);
  if (code === 0 && !isDay) return <Moon size={size} strokeWidth={1.7} />;
  const icons: Record<WeatherIconKey, typeof Sun> = {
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
  const Icon = icons[icon] ?? HelpCircle;
  return <Icon size={size} strokeWidth={1.7} />;
}

function currentLocationLabel(data: WeatherData): string {
  return [data.location.name, data.location.admin1, data.location.country]
    .filter((part, index, list) => Boolean(part) && list.indexOf(part) === index)
    .join(' · ');
}

export default function WeatherQuery() {
  const [query, setQuery] = useState('北京');
  const [resolvedCity, setResolvedCity] = useState('北京');
  const [data, setData] = useState<WeatherData | null>(null);
  const [origin, setOrigin] = useState<'edge' | 'direct' | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [view, setView] = useState<ViewMode>('hourly');
  const requestId = useRef(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const loadWeather = useCallback(async (cityInput: string) => {
    const city = cityInput.trim();
    if (!city) return;
    const seq = ++requestId.current;
    setLoading(true);
    setError('');
    setResolvedCity(city);
    try {
      const result = await fetchWeatherForCity(city);
      if (!alive.current || seq !== requestId.current) return;
      setData(result.data);
      setOrigin(result.origin);
    } catch (cause) {
      if (!alive.current || seq !== requestId.current) return;
      setError(cause instanceof Error ? cause.message : '天气数据加载失败，请稍后重试');
    } finally {
      if (alive.current && seq === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWeather('北京');
  }, [loadWeather]);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void loadWeather(query);
  };

  const hourlyRange = useMemo(() => {
    if (!data || data.hourly.length === 0) return { min: 0, max: 1 };
    const values = data.hourly.map((hour) => hour.temperature);
    return { min: Math.min(...values), max: Math.max(...values) };
  }, [data]);

  const today = data?.daily[0];

  return (
    <ToolLayout
      toolId="weather-query"
      title="实时天气与 7 日预报"
      description="中文城市搜索与热门城市快捷切换，WMO 天气码图标与中文描述、当前实况、24 小时温度趋势和 7 天预报"
      runtime="edge"
      category="query"
      icon="CloudSun"
      privacyNote="城市名 / 坐标会发送至 Open-Meteo 公共天气接口，用于获取天气数据；本站不会保存您的位置信息。"
      headerActions={
        <Button
          size="sm"
          variant="secondary"
          icon={<RefreshCw size={14} strokeWidth={1.8} className={loading ? 'animate-spin' : ''} />}
          onClick={() => void loadWeather(resolvedCity)}
          disabled={loading}
        >
          刷新
        </Button>
      }
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="城市搜索" hint="中文 / English">
          <form onSubmit={submitSearch} className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <MapPin
                size={14}
                strokeWidth={1.8}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint"
              />
              <input
                value={query}
                aria-label="城市名称"
                placeholder="输入城市，如 南昌 / Tokyo"
                onChange={(event) => setQuery(event.target.value)}
                className="h-9 w-full rounded-[var(--radius-control)] border border-line bg-elevated pl-8 pr-2.5 text-[13px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
              />
            </div>
            <Button
              type="submit"
              size="sm"
              variant="primary"
              icon={<Search size={14} strokeWidth={1.8} />}
              disabled={loading || !query.trim()}
            >
              查询
            </Button>
          </form>
          <div className="flex flex-wrap gap-1.5">
            {HOT_CITIES.map((city) => (
              <button
                key={city}
                type="button"
                aria-pressed={resolvedCity === city}
                onClick={() => {
                  setQuery(city);
                  void loadWeather(city);
                }}
                className={`rounded-[var(--radius-pill)] border px-2.5 py-1 text-[12px] transition-natural ${
                  resolvedCity === city
                    ? 'border-accent/40 bg-accent/10 text-accent'
                    : 'border-line bg-surface text-ink-soft hover:border-line-strong hover:text-ink'
                }`}
              >
                {city}
              </button>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            {origin === 'direct'
              ? '当前为浏览器直连 Open-Meteo 兜底模式（本地开发或边缘接口未部署时自动启用）。'
              : '优先通过本站边缘接口 /api/weather 获取数据，带 10 分钟缓存。'}
          </p>
        </PanelSection>

        <PanelSection title="数据说明" hint="WMO">
          <ul className="flex flex-col gap-1.5 text-[11px] leading-relaxed text-ink-faint">
            <li>· 天气码采用 WMO 标准，已映射为中文描述与对应图标。</li>
            <li>· 当前实况、24 小时逐时与 7 天日预报均来自 Open-Meteo。</li>
            <li>· 逐小时从当前整点起截取未来 24 小时。</li>
          </ul>
          {data && (
            <p className="font-mono text-[10px] tabular-nums text-ink-faint">
              更新于 {formatClock(data.updatedAt)}
            </p>
          )}
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        {!data && loading && (
          <div className="surface-card flex min-h-64 flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] p-8 text-ink-faint">
            <Loader2 size={22} className="animate-spin" strokeWidth={1.7} />
            <p className="text-[12px]">正在获取 {resolvedCity} 的天气…</p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="surface-card flex flex-col items-start gap-2 rounded-[var(--radius-card)] border-accent/30 p-5"
          >
            <p className="text-[13px] font-medium text-accent">天气加载失败</p>
            <p className="text-[12px] leading-relaxed text-ink-soft">{error}</p>
            <Button size="sm" onClick={() => void loadWeather(resolvedCity)}>
              重试
            </Button>
          </div>
        )}

        {data && (
          <>
            <section className="surface-card relative overflow-hidden rounded-[var(--radius-card)] p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[12px] text-ink-soft">
                    <MapPin size={13} strokeWidth={1.8} />
                    <span className="truncate">{currentLocationLabel(data)}</span>
                  </p>
                  <p className="mt-1 font-mono text-[11px] tabular-nums text-ink-faint">
                    当地时间 {data.current.time.replace('T', ' ')}
                  </p>
                </div>
                <span className="rounded-[var(--radius-pill)] border border-line bg-elevated px-2.5 py-1 text-[11px] text-ink-soft">
                  {describeWmo(data.current.weatherCode).label}
                </span>
              </div>

              <div className="mt-5 flex items-center gap-5">
                <div className="text-accent">
                  <WeatherGlyph code={data.current.weatherCode} isDay={data.current.isDay} size={54} />
                </div>
                <div>
                  <p className="flex items-start font-mono text-[52px] font-semibold leading-none tabular-nums tracking-tight text-ink">
                    {roundTemperature(data.current.temperature)}
                    <span className="mt-1.5 ml-1 text-[18px] font-normal text-ink-faint">
                      {data.units.temperature}
                    </span>
                  </p>
                  <p className="mt-2 text-[12px] text-ink-soft">
                    {describeWmo(data.current.weatherCode).label} · 体感{' '}
                    {roundTemperature(data.current.apparentTemperature)}
                    {data.units.temperature}
                  </p>
                </div>
              </div>

              <dl className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 p-3">
                  <dt className="flex items-center gap-1 text-[11px] text-ink-faint">
                    <Thermometer size={12} strokeWidth={1.8} /> 体感温度
                  </dt>
                  <dd className="mt-1 font-mono text-[16px] font-semibold tabular-nums text-ink">
                    {roundTemperature(data.current.apparentTemperature)}°
                  </dd>
                </div>
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 p-3">
                  <dt className="flex items-center gap-1 text-[11px] text-ink-faint">
                    <Droplets size={12} strokeWidth={1.8} /> 相对湿度
                  </dt>
                  <dd className="mt-1 font-mono text-[16px] font-semibold tabular-nums text-ink">
                    {Math.round(data.current.humidity)}%
                  </dd>
                </div>
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 p-3">
                  <dt className="flex items-center gap-1 text-[11px] text-ink-faint">
                    <Wind size={12} strokeWidth={1.8} /> 风速
                  </dt>
                  <dd className="mt-1 font-mono text-[16px] font-semibold tabular-nums text-ink">
                    {Math.round(data.current.windSpeed)}
                    <span className="ml-1 text-[10px] font-normal text-ink-faint">
                      {data.units.windSpeed}
                    </span>
                  </dd>
                </div>
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated/60 p-3">
                  <dt className="flex items-center gap-1 text-[11px] text-ink-faint">
                    <CloudRain size={12} strokeWidth={1.8} /> 今日降水概率
                  </dt>
                  <dd className="mt-1 font-mono text-[16px] font-semibold tabular-nums text-ink">
                    {Math.round(today?.precipitationProbability ?? 0)}%
                  </dd>
                </div>
              </dl>
            </section>

            <section className="surface-card rounded-[var(--radius-card)] p-4">
              <FluidSegmented
                options={VIEW_OPTIONS}
                value={view}
                onChange={setView}
                layoutId="weather-view"
                ariaLabel="天气视图切换"
                compact
              />

              {view === 'hourly' ? (
                <div className="mt-4 flex flex-col gap-4">
                  <div className="overflow-x-auto pb-1">
                    <div
                      className="flex min-w-max items-end gap-1"
                      aria-label="逐小时温度趋势条"
                      role="img"
                    >
                      {data.hourly.map((hour) => {
                        const span = Math.max(1, hourlyRange.max - hourlyRange.min);
                        const ratio = (hour.temperature - hourlyRange.min) / span;
                        const height = Math.round(12 + ratio * 44);
                        return (
                          <div key={hour.time} className="flex w-7 flex-col items-center gap-1">
                            <div className="flex h-14 items-end">
                              <span
                                className="block w-1.5 rounded-full bg-accent/70"
                                style={{ height }}
                              />
                            </div>
                            <span className="font-mono text-[10px] tabular-nums text-ink-faint">
                              {formatHourLabel(hour.time)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-8">
                    {data.hourly.map((hour, index) => (
                      <div
                        key={hour.time}
                        className="flex flex-col items-center gap-1 rounded-[var(--radius-control)] border border-line bg-elevated/50 px-2 py-2.5"
                      >
                        <span className="font-mono text-[10px] tabular-nums text-ink-faint">
                          {index === 0 ? '现在' : formatHourLabel(hour.time)}
                        </span>
                        <span className="text-ink-soft">
                          <WeatherGlyph code={hour.weatherCode} size={18} />
                        </span>
                        <span className="font-mono text-[13px] font-semibold tabular-nums text-ink">
                          {roundTemperature(hour.temperature)}°
                        </span>
                        <span className="text-[10px] tabular-nums text-ink-faint">
                          {Math.round(hour.precipitationProbability)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <ul className="mt-4 flex flex-col divide-y divide-[var(--border-subtle)]">
                  {data.daily.map((day, index) => (
                    <li key={day.date} className="flex items-center gap-3 py-2.5">
                      <div className="w-14 shrink-0">
                        <p className="text-[12px] font-medium text-ink">
                          {formatDayLabel(day.date, index)}
                        </p>
                        <p className="font-mono text-[10px] tabular-nums text-ink-faint">
                          {formatDateShort(day.date)}
                        </p>
                      </div>
                      <span className="text-ink-soft">
                        <WeatherGlyph code={day.weatherCode} size={20} />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[12px] text-ink-soft">
                        {describeWmo(day.weatherCode).label}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-ink-faint">
                        {Math.round(day.precipitationProbability)}%
                      </span>
                      <span className="w-20 shrink-0 text-right font-mono text-[12px] tabular-nums text-ink">
                        {roundTemperature(day.min)}° / {roundTemperature(day.max)}°
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </ToolLayout>
  );
}
