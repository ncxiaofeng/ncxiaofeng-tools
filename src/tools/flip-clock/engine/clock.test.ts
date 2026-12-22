import { describe, expect, it } from 'vitest';
import {
  CLOCK_STYLE_MAP,
  CLOCK_THEMES,
  DEFAULT_CLOCK_SETTINGS,
  formatClockText,
  getClockDisplay,
  sanitizeClockSettings,
} from './clock';

describe('flip-clock 纯逻辑', () => {
  it('24 小时制显示两位数字段', () => {
    const display = getClockDisplay(new Date(2025, 0, 5, 13, 5, 7), {
      hour12: false,
      showSeconds: true,
      showDate: true,
    });
    expect(display).toMatchObject({
      hours: '13',
      minutes: '05',
      seconds: '07',
      period: '',
    });
    expect(display.date).toBe('2025 年 1 月 5 日 · 星期日');
  });

  it('12 小时制正确处理午夜与下午', () => {
    const midnight = getClockDisplay(new Date(2025, 0, 5, 0, 5, 7), {
      hour12: true,
      showSeconds: true,
      showDate: false,
    });
    expect(midnight).toMatchObject({ hours: '12', minutes: '05', seconds: '07', period: 'AM', date: '' });
    const afternoon = getClockDisplay(new Date(2025, 0, 5, 13, 5, 7), {
      hour12: true,
      showSeconds: true,
      showDate: false,
    });
    expect(afternoon).toMatchObject({ hours: '01', period: 'PM' });
  });

  it('关闭秒数 / 日期时输出占位与空日期', () => {
    const display = getClockDisplay(new Date(2025, 0, 5, 13, 5, 7), {
      hour12: false,
      showSeconds: false,
      showDate: false,
    });
    expect(display.seconds).toBe('--');
    expect(display.date).toBe('');
    expect(formatClockText(new Date(2025, 0, 5, 13, 5, 7), { hour12: false, showSeconds: false })).toBe(
      '13:05',
    );
    expect(formatClockText(new Date(2025, 0, 5, 13, 5, 7), { hour12: true, showSeconds: true })).toBe(
      '01:05:07 PM',
    );
  });

  it('三套主题主题配色齐全，设置收敛对坏数据回落默认', () => {
    expect(CLOCK_THEMES.map((theme) => theme.value)).toEqual(['midnight', 'paper', 'amber']);
    expect(CLOCK_STYLE_MAP.paper.label).toBe('纸面');
    expect(sanitizeClockSettings(null)).toEqual(DEFAULT_CLOCK_SETTINGS);
    expect(sanitizeClockSettings({ hour12: true, showSeconds: false, showDate: false, style: 'neon' })).toEqual({
      hour12: true,
      showSeconds: false,
      showDate: false,
      style: 'midnight',
    });
  });
});
