import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MARQUEE_SETTINGS,
  estimateMarqueeTextWidth,
  marqueeAnimationDuration,
  marqueeDurationSeconds,
  sanitizeMarqueeSettings,
} from './marquee';

describe('led-marquee 纯逻辑', () => {
  it('设置收敛对字号 / 速度 / 颜色做夹紧与校验', () => {
    expect(sanitizeMarqueeSettings(null)).toEqual(DEFAULT_MARQUEE_SETTINGS);
    const sanitized = sanitizeMarqueeSettings({
      text: '测试',
      fontSize: 999,
      speed: 1,
      textColor: 'red',
      backgroundColor: '#112233',
      ledDots: false,
    });
    expect(sanitized).toEqual({
      text: '测试',
      fontSize: 240,
      speed: 30,
      textColor: DEFAULT_MARQUEE_SETTINGS.textColor,
      backgroundColor: '#112233',
      ledDots: false,
    });
    expect(sanitizeMarqueeSettings({ fontSize: 1, speed: 999 }).speed).toBe(400);
    expect(sanitizeMarqueeSettings({ fontSize: 1 }).fontSize).toBe(20);
  });

  it('文字宽度估算：中文全角宽于拉丁字符', () => {
    expect(estimateMarqueeTextWidth('中文', 100)).toBeGreaterThan(estimateMarqueeTextWidth('ab', 100));
    expect(estimateMarqueeTextWidth('中', 96)).toBeCloseTo(96);
    expect(estimateMarqueeTextWidth('A', 100)).toBeCloseTo(62);
    expect(estimateMarqueeTextWidth('', 100)).toBe(0);
  });

  it('滚动时长随速度提高而缩短，并支持边界夹紧', () => {
    const slow = marqueeDurationSeconds('你好 FengTools', 96, 60);
    const fast = marqueeDurationSeconds('你好 FengTools', 96, 300);
    expect(fast).toBeLessThan(slow);
    expect(marqueeDurationSeconds('A', 20, 400, 1)).toBe(2);
    expect(marqueeDurationSeconds('A', 240, 30, 100000)).toBe(240);
  });

  it('CSS 动画时长字符串带单位', () => {
    expect(marqueeAnimationDuration('hello', 96, 160)).toMatch(/^\d+\.\d{2}s$/);
  });
});
