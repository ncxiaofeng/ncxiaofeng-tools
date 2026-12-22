import { pad2 } from '../../../shared/utils/dateKey';

/** 翻页时钟纯逻辑：12/24 小时制、秒数与日期格式化、主题与偏好收敛。 */

export type ClockStyle = 'midnight' | 'paper' | 'amber';

export interface ClockSettings {
  hour12: boolean;
  showSeconds: boolean;
  showDate: boolean;
  style: ClockStyle;
}

export interface ClockTheme {
  value: ClockStyle;
  label: string;
  background: string;
  foreground: string;
  muted: string;
  accent: string;
  digitBackground: string;
  digitBorder: string;
}

export const FLIP_CLOCK_STORAGE_KEY = 'fengtools:flip-clock';

export const CLOCK_THEMES: readonly ClockTheme[] = [
  {
    value: 'midnight',
    label: '暗房',
    background: '#07080a',
    foreground: '#f5f2e9',
    muted: '#8d8a83',
    accent: '#e5483b',
    digitBackground: '#121419',
    digitBorder: 'rgba(255, 255, 255, 0.1)',
  },
  {
    value: 'paper',
    label: '纸面',
    background: '#efede6',
    foreground: '#111318',
    muted: '#7d786e',
    accent: '#d93829',
    digitBackground: '#fbfaf7',
    digitBorder: 'rgba(17, 19, 24, 0.14)',
  },
  {
    value: 'amber',
    label: '琥珀',
    background: '#161006',
    foreground: '#ffc24a',
    muted: '#a77a2c',
    accent: '#ff7a1a',
    digitBackground: '#24190a',
    digitBorder: 'rgba(255, 194, 74, 0.22)',
  },
] as const;

export const CLOCK_STYLE_MAP: Readonly<Record<ClockStyle, ClockTheme>> = Object.fromEntries(
  CLOCK_THEMES.map((theme) => [theme.value, theme]),
) as Record<ClockStyle, ClockTheme>;

export const DEFAULT_CLOCK_SETTINGS: ClockSettings = {
  hour12: false,
  showSeconds: true,
  showDate: true,
  style: 'midnight',
};

export function sanitizeClockSettings(raw: unknown): ClockSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CLOCK_SETTINGS };
  const source = raw as Record<string, unknown>;
  const style = CLOCK_THEMES.some((theme) => theme.value === source.style)
    ? (source.style as ClockStyle)
    : DEFAULT_CLOCK_SETTINGS.style;
  return {
    hour12: source.hour12 === true,
    showSeconds: source.showSeconds !== false,
    showDate: source.showDate !== false,
    style,
  };
}

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'] as const;

export interface ClockDisplay {
  hours: string;
  minutes: string;
  seconds: string;
  period: '' | 'AM' | 'PM';
  date: string;
}

/** 把 Date 拆成可渲染的两位数字段；date 为空串表示关闭日期显示。 */
export function getClockDisplay(
  date: Date,
  settings: Pick<ClockSettings, 'hour12' | 'showSeconds' | 'showDate'>,
): ClockDisplay {
  const rawHours = date.getHours();
  const hours = settings.hour12 ? rawHours % 12 || 12 : rawHours;
  return {
    hours: pad2(hours),
    minutes: pad2(date.getMinutes()),
    seconds: settings.showSeconds ? pad2(date.getSeconds()) : '--',
    period: settings.hour12 ? (rawHours < 12 ? 'AM' : 'PM') : '',
    date: settings.showDate
      ? `${date.getFullYear()} 年 ${date.getMonth() + 1} 月 ${date.getDate()} 日 · ${WEEKDAYS[date.getDay()]}`
      : '',
  };
}

/** 纯文本时间（用于 aria 标签 / 测试）。 */
export function formatClockText(date: Date, settings: Pick<ClockSettings, 'hour12' | 'showSeconds'>): string {
  const display = getClockDisplay(date, { ...settings, showDate: false });
  const base = `${display.hours}:${display.minutes}${settings.showSeconds ? `:${display.seconds}` : ''}`;
  return display.period ? `${base} ${display.period}` : base;
}
