/**
 * 屏幕检测引擎（纯函数、无 DOM 依赖）：
 * 坏点 / 色彩检测序列、屏幕直尺校准与角度量角器刻度。
 */

export type ScreenPatternKind = 'solid' | 'grayscale' | 'gradient' | 'colorbars';

export interface ScreenPattern {
  id: string;
  label: string;
  hint: string;
  kind: ScreenPatternKind;
  /** 可直接用于 CSS background 的值。 */
  background: string;
}

function buildGrayscaleBackground(bands = 8): string {
  const stops: string[] = [];
  for (let index = 0; index < bands; index += 1) {
    const value = Math.round((index / (bands - 1)) * 255)
      .toString(16)
      .padStart(2, '0');
    const color = `#${value}${value}${value}`;
    const start = (index / bands) * 100;
    const end = ((index + 1) / bands) * 100;
    stops.push(`${color} ${start}% ${end}%`);
  }
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

function buildColorBarsBackground(): string {
  const bars = ['#FFFFFF', '#FFFF00', '#00FFFF', '#00FF00', '#FF00FF', '#FF0000', '#0000FF', '#000000'];
  const stops = bars.map((color, index) => {
    const start = (index / bars.length) * 100;
    const end = ((index + 1) / bars.length) * 100;
    return `${color} ${start}% ${end}%`;
  });
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}

/** 全屏检测序列：纯色 → 灰阶 → 渐变 → 彩条。 */
export const SCREEN_TEST_PATTERNS: readonly ScreenPattern[] = [
  { id: 'black', label: '纯黑', hint: '检查亮点 / 漏光', kind: 'solid', background: '#000000' },
  { id: 'white', label: '纯白', hint: '检查坏点 / 暗斑', kind: 'solid', background: '#FFFFFF' },
  { id: 'red', label: '纯红', hint: '检查红色子像素', kind: 'solid', background: '#FF0000' },
  { id: 'green', label: '纯绿', hint: '检查绿色子像素', kind: 'solid', background: '#00FF00' },
  { id: 'blue', label: '纯蓝', hint: '检查蓝色子像素', kind: 'solid', background: '#0000FF' },
  { id: 'gray', label: '中灰', hint: '检查亮度均匀度', kind: 'solid', background: '#808080' },
  { id: 'grayscale', label: '灰阶', hint: '检查灰阶过渡', kind: 'grayscale', background: buildGrayscaleBackground() },
  {
    id: 'gradient',
    label: '渐变',
    hint: '检查色彩断阶 / 色带',
    kind: 'gradient',
    background: 'linear-gradient(90deg, #000000 0%, #FFFFFF 100%)',
  },
  { id: 'colorbars', label: '彩条', hint: '检查色彩还原', kind: 'colorbars', background: buildColorBarsBackground() },
];

/** 在检测序列中循环移动（delta 可为负；结果始终归一化到 [0, total)）。 */
export function nextPatternIndex(index: number, delta: number, total = SCREEN_TEST_PATTERNS.length): number {
  if (!Number.isInteger(total) || total < 1) throw new Error('检测序列长度必须为正整数');
  if (!Number.isFinite(index) || !Number.isFinite(delta)) return 0;
  const normalized = ((Math.trunc(index) + Math.trunc(delta)) % total + total) % total;
  return normalized;
}

/** 取检测序列中的下一个模式（自动循环）。 */
export function getNextPattern(index: number, delta = 1): ScreenPattern {
  return SCREEN_TEST_PATTERNS[nextPatternIndex(index, delta)]!;
}

/** 银行卡标准尺寸（ISO/IEC 7810 ID-1）。 */
export const BANK_CARD_WIDTH_MM = 85.6;
export const BANK_CARD_HEIGHT_MM = 53.98;

/** 96 DPI 下的 CSS 像素/毫米默认值（约 3.7795 px/mm）。 */
export function defaultPxPerMm(): number {
  return 96 / 25.4;
}

export function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/** 用银行卡标准宽 85.6mm 在屏幕上的像素宽度反推 px/mm。 */
export function pxPerMmFromBankCard(cardWidthPx: number): number {
  if (!isPositiveFinite(cardWidthPx)) throw new Error('银行卡像素宽度必须大于 0');
  return cardWidthPx / BANK_CARD_WIDTH_MM;
}

/** 将 px/mm 限制在合理可调范围（0.5–20）。 */
export function clampPxPerMm(value: number, min = 0.5, max = 20): number {
  if (!Number.isFinite(value)) return defaultPxPerMm();
  return Math.min(max, Math.max(min, value));
}

/** 校验 px/mm。 */
export function assertPxPerMm(value: number): void {
  if (!Number.isFinite(value) || value <= 0 || value > 100) {
    throw new Error('px/mm 校准值必须为 0–100 之间的正数');
  }
}

export function mmToPx(mm: number, pxPerMm: number): number {
  assertPxPerMm(pxPerMm);
  if (!Number.isFinite(mm) || mm < 0) throw new Error('毫米长度不能为负');
  return mm * pxPerMm;
}

export function pxToMm(px: number, pxPerMm: number): number {
  assertPxPerMm(pxPerMm);
  if (!Number.isFinite(px) || px < 0) throw new Error('像素长度不能为负');
  return px / pxPerMm;
}

export type RulerUnit = 'metric' | 'imperial';

export interface RulerTick {
  /** 相对直尺起点的像素位置。 */
  positionPx: number;
  /** level 越大刻度越长：0 = 最小刻度，1 / 2 / 3 逐级。 */
  level: number;
  label?: string;
}

function validateRuler(length: number, pxPerMm: number): void {
  assertPxPerMm(pxPerMm);
  if (!isPositiveFinite(length)) throw new Error('直尺长度必须大于 0');
  if (length > 1000) throw new Error('直尺长度超出支持范围（最大 1000）');
}

/** 厘米直尺：每 1mm 小刻度、5mm 中刻度、10mm 主刻度并标注厘米数。 */
export function buildMetricTicks(pxPerMm: number, lengthMm: number): RulerTick[] {
  validateRuler(lengthMm, pxPerMm);
  const ticks: RulerTick[] = [];
  const lastMm = Math.floor(lengthMm + 1e-9);
  for (let mm = 0; mm <= lastMm; mm += 1) {
    const isCentimeter = mm % 10 === 0;
    const isHalfCentimeter = mm % 5 === 0;
    ticks.push({
      positionPx: mm * pxPerMm,
      level: isCentimeter ? 2 : isHalfCentimeter ? 1 : 0,
      label: isCentimeter ? String(mm / 10) : undefined,
    });
  }
  return ticks;
}

/** 英寸直尺：1/16 英寸最小刻度，1 英寸主刻度并标注英寸数。 */
export function buildInchTicks(pxPerMm: number, lengthInches: number): RulerTick[] {
  validateRuler(lengthInches, pxPerMm);
  const ticks: RulerTick[] = [];
  const totalSixteenths = Math.floor(lengthInches * 16 + 1e-9);
  for (let step = 0; step <= totalSixteenths; step += 1) {
    const positionInches = step / 16;
    let level = 0;
    if (step % 16 === 0) level = 3;
    else if (step % 8 === 0) level = 2;
    else if (step % 4 === 0) level = 1;
    ticks.push({
      positionPx: positionInches * 25.4 * pxPerMm,
      level,
      label: step % 16 === 0 ? String(step / 16) : undefined,
    });
  }
  return ticks;
}

export interface ProtractorTick {
  /** 0–180 度。 */
  angle: number;
  level: number;
  label?: string;
}

/** 量角器刻度：每 1° 小刻度、5° 中刻度、10° 主刻度并标注角度。 */
export function buildProtractorTicks(): ProtractorTick[] {
  const ticks: ProtractorTick[] = [];
  for (let angle = 0; angle <= 180; angle += 1) {
    const isMajor = angle % 10 === 0;
    const isFive = angle % 5 === 0;
    ticks.push({
      angle,
      level: isMajor ? 2 : isFive ? 1 : 0,
      label: isMajor ? String(angle) : undefined,
    });
  }
  return ticks;
}

/** 屏幕上银行卡示意框高度（px）。 */
export function bankCardHeightPx(pxPerMm: number): number {
  assertPxPerMm(pxPerMm);
  return BANK_CARD_HEIGHT_MM * pxPerMm;
}
