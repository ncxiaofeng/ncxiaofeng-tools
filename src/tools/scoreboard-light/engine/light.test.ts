import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LIGHT_SETTINGS,
  brightnessOverlayAlpha,
  clampBrightness,
  clampKelvin,
  kelvinToHex,
  kelvinToRgb,
  lightColorHex,
  sanitizeLightSettings,
  sanitizeScoreboardLightState,
} from './light';

describe('scoreboard-light 补光灯纯逻辑', () => {
  it('色温 2700–6500K 换算为 RGB / HEX', () => {
    expect(clampKelvin(1000)).toBe(2700);
    expect(clampKelvin(99999)).toBe(6500);
    expect(clampKelvin(Number.NaN)).toBe(DEFAULT_LIGHT_SETTINGS.kelvin);

    const warm = kelvinToRgb(2700);
    expect(warm.r).toBe(255);
    expect(warm.g).toBeGreaterThan(warm.b);
    expect(warm.b).toBeLessThan(warm.g);

    const cool = kelvinToRgb(6500);
    expect(cool.r).toBe(255);
    expect(cool.g).toBeGreaterThan(240);
    expect(cool.b).toBeGreaterThan(240);
    expect(cool.g).toBeGreaterThanOrEqual(warm.g);
    expect(cool.b).toBeGreaterThan(warm.b);

    expect(kelvinToHex(2700)).toMatch(/^#[0-9A-F]{6}$/);
    expect(kelvinToHex(6500)).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('亮度通过遮罩换算并夹紧 10–100', () => {
    expect(clampBrightness(0)).toBe(10);
    expect(clampBrightness(1000)).toBe(100);
    expect(brightnessOverlayAlpha(100)).toBe(0);
    expect(brightnessOverlayAlpha(10)).toBeCloseTo(0.9);
    expect(brightnessOverlayAlpha(0)).toBeCloseTo(0.9);
    expect(brightnessOverlayAlpha(999)).toBe(0);
  });

  it('自定义颜色与色温模式输出当前颜色', () => {
    expect(lightColorHex(DEFAULT_LIGHT_SETTINGS)).toBe(kelvinToHex(5000));
    expect(
      lightColorHex({ ...DEFAULT_LIGHT_SETTINGS, source: 'custom', customColor: '#ffeedd' }),
    ).toBe('#FFEEDD');
  });

  it('设置与组合状态收敛处理坏数据', () => {
    expect(sanitizeLightSettings(null)).toEqual(DEFAULT_LIGHT_SETTINGS);
    expect(
      sanitizeLightSettings({ source: 'custom', kelvin: 9000, customColor: 'bad', brightness: 0 }),
    ).toEqual({
      source: 'custom',
      kelvin: 6500,
      customColor: DEFAULT_LIGHT_SETTINGS.customColor,
      brightness: 10,
    });

    expect(sanitizeScoreboardLightState(null)).toMatchObject({ mode: 'scoreboard' });
    expect(sanitizeScoreboardLightState(null).scoreboard.teams).toHaveLength(2);
    expect(
      sanitizeScoreboardLightState({ mode: 'light', light: { source: 'custom', brightness: 42 } }).mode,
    ).toBe('light');
    expect(sanitizeScoreboardLightState({ mode: 'other' }).mode).toBe('scoreboard');
  });
});
