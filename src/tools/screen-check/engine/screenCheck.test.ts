import { describe, expect, it } from 'vitest';
import {
  BANK_CARD_HEIGHT_MM,
  BANK_CARD_WIDTH_MM,
  SCREEN_TEST_PATTERNS,
  bankCardHeightPx,
  buildInchTicks,
  buildMetricTicks,
  buildProtractorTicks,
  clampPxPerMm,
  defaultPxPerMm,
  getNextPattern,
  mmToPx,
  nextPatternIndex,
  pxPerMmFromBankCard,
  pxToMm,
  type ScreenPattern,
} from './screenCheck';

describe('screen-check 坏点与色彩检测序列', () => {
  it('覆盖纯黑/纯白/红/绿/蓝/灰阶/渐变/彩条', () => {
    const ids = SCREEN_TEST_PATTERNS.map((pattern) => pattern.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const required of ['black', 'white', 'red', 'green', 'blue', 'grayscale', 'gradient', 'colorbars']) {
      expect(ids).toContain(required);
    }
    const solid = (id: string) => SCREEN_TEST_PATTERNS.find((pattern) => pattern.id === id);
    expect(solid('black')).toMatchObject({ kind: 'solid', background: '#000000' });
    expect(solid('white')).toMatchObject({ kind: 'solid', background: '#FFFFFF' });
    expect(solid('red')).toMatchObject({ kind: 'solid', background: '#FF0000' });
    expect(solid('green')).toMatchObject({ kind: 'solid', background: '#00FF00' });
    expect(solid('blue')).toMatchObject({ kind: 'solid', background: '#0000FF' });
    expect(solid('grayscale')?.background).toContain('linear-gradient');
    expect(solid('gradient')?.background).toContain('linear-gradient');
    expect(solid('colorbars')?.background).toContain('#FFFF00');
    expect(SCREEN_TEST_PATTERNS.every((pattern) => pattern.label.length > 0 && pattern.hint.length > 0)).toBe(true);
  });

  it('方向键切换循环归一化到合法索引', () => {
    const total = SCREEN_TEST_PATTERNS.length;
    expect(nextPatternIndex(0, 1)).toBe(1);
    expect(nextPatternIndex(total - 1, 1)).toBe(0);
    expect(nextPatternIndex(0, -1)).toBe(total - 1);
    expect(nextPatternIndex(2, -10)).toBe((2 - 10 + total * 2) % total);
    expect(nextPatternIndex(0, 1, 1)).toBe(0);
    expect(() => nextPatternIndex(0, 1, 0)).toThrow(/正整数/);
    expect(getNextPattern(total - 1, 1).id).toBe(SCREEN_TEST_PATTERNS[0]!.id);
    expect(getNextPattern(0, -1).id).toBe(SCREEN_TEST_PATTERNS[total - 1]!.id);
  });
});

describe('screen-check 直尺校准', () => {
  it('银行卡标准宽 85.6mm 反推 px/mm', () => {
    expect(BANK_CARD_WIDTH_MM).toBe(85.6);
    expect(BANK_CARD_HEIGHT_MM).toBe(53.98);
    expect(pxPerMmFromBankCard(85.6)).toBeCloseTo(1, 10);
    expect(pxPerMmFromBankCard(320)).toBeCloseTo(320 / 85.6, 10);
    expect(bankCardHeightPx(pxPerMmFromBankCard(320))).toBeCloseTo((320 / 85.6) * 53.98, 8);
    expect(() => pxPerMmFromBankCard(0)).toThrow(/大于 0/);
    expect(() => pxPerMmFromBankCard(-3)).toThrow(/大于 0/);
    expect(() => pxPerMmFromBankCard(Number.NaN)).toThrow(/大于 0/);
  });

  it('默认 96 DPI 比例与 mm/px 双向换算', () => {
    expect(defaultPxPerMm()).toBeCloseTo(3.779527559, 6);
    expect(clampPxPerMm(-1)).toBe(0.5);
    expect(clampPxPerMm(999)).toBe(20);
    expect(clampPxPerMm(Number.NaN)).toBeCloseTo(defaultPxPerMm(), 10);
    expect(mmToPx(25.4, defaultPxPerMm())).toBeCloseTo(96, 10);
    expect(pxToMm(96, defaultPxPerMm())).toBeCloseTo(25.4, 10);
    expect(pxToMm(mmToPx(42, 4), 4)).toBeCloseTo(42, 10);
    expect(() => mmToPx(10, 0)).toThrow(/px\/mm/);
    expect(() => mmToPx(-1, 4)).toThrow(/不能为负/);
    expect(() => pxToMm(-1, 4)).toThrow(/不能为负/);
  });

  it('厘米刻度：每 mm 一格、5mm 中刻度、10mm 标注厘米', () => {
    const ticks = buildMetricTicks(4, 20);
    expect(ticks).toHaveLength(21);
    expect(ticks[0]).toEqual({ positionPx: 0, level: 2, label: '0' });
    expect(ticks[5]).toMatchObject({ positionPx: 20, level: 1, label: undefined });
    expect(ticks[10]).toMatchObject({ positionPx: 40, level: 2, label: '1' });
    expect(ticks[20]).toMatchObject({ positionPx: 80, level: 2, label: '2' });
    expect(ticks.filter((tick) => tick.label !== undefined).map((tick) => tick.label)).toEqual(['0', '1', '2']);
    expect(ticks.every((tick, index) => index === 0 || tick.positionPx > ticks[index - 1]!.positionPx)).toBe(true);
    expect(() => buildMetricTicks(4, 0)).toThrow(/大于 0/);
    expect(() => buildMetricTicks(4, 1001)).toThrow(/超出支持范围/);
  });

  it('英寸刻度：1/16 英寸最小刻度、主刻度标注英寸', () => {
    const ticks = buildInchTicks(4, 2);
    expect(ticks).toHaveLength(33);
    expect(ticks[0]).toEqual({ positionPx: 0, level: 3, label: '0' });
    expect(ticks[16]).toMatchObject({ level: 3, label: '1' });
    expect(ticks[16]!.positionPx).toBeCloseTo(25.4 * 4, 8);
    expect(ticks[32]).toMatchObject({ level: 3, label: '2' });
    expect(ticks[8]).toMatchObject({ level: 2, label: undefined });
    expect(ticks[4]).toMatchObject({ level: 1, label: undefined });
    expect(ticks[1]).toMatchObject({ level: 0, label: undefined });
    expect(ticks.filter((tick) => tick.label !== undefined).map((tick) => tick.label)).toEqual(['0', '1', '2']);
  });

  it('所有刻度位置均在直尺像素长度内且单调递增', () => {
    const metric = buildMetricTicks(3.7795, 150);
    expect(metric[metric.length - 1]!.positionPx).toBeCloseTo(150 * 3.7795, 6);
    expect(metric.every((tick, index) => index === 0 || tick.positionPx > metric[index - 1]!.positionPx)).toBe(true);

    const inch = buildInchTicks(3.7795, 6);
    expect(inch[inch.length - 1]!.positionPx).toBeCloseTo(6 * 25.4 * 3.7795, 6);
    expect(inch.every((tick, index) => index === 0 || tick.positionPx > inch[index - 1]!.positionPx)).toBe(true);
  });
});

describe('screen-check 量角器刻度', () => {
  it('0–180° 每度一格，5° 中刻度，10° 标注角度', () => {
    const ticks = buildProtractorTicks();
    expect(ticks).toHaveLength(181);
    expect(ticks[0]).toEqual({ angle: 0, level: 2, label: '0' });
    expect(ticks[5]).toEqual({ angle: 5, level: 1, label: undefined });
    expect(ticks[10]).toEqual({ angle: 10, level: 2, label: '10' });
    expect(ticks[90]).toEqual({ angle: 90, level: 2, label: '90' });
    expect(ticks[180]).toEqual({ angle: 180, level: 2, label: '180' });
    expect(ticks.filter((tick) => tick.label !== undefined)).toHaveLength(19);
    expect(ticks.every((tick, index) => tick.angle === index)).toBe(true);
  });

  it('模式对象字段完整', () => {
    for (const pattern of SCREEN_TEST_PATTERNS as readonly ScreenPattern[]) {
      expect(pattern.background.length).toBeGreaterThan(0);
      expect(pattern.kind).toMatch(/^(solid|grayscale|gradient|colorbars)$/);
    }
  });
});
