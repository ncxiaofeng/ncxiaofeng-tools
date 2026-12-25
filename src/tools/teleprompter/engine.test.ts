import { describe, expect, it } from 'vitest';
import {
  analyzeScript,
  clampFontSize,
  clampGuidePosition,
  clampLineHeight,
  clampMarginX,
  clampSpeed,
  computeScrollProgress,
  estimateScrollDurationSeconds,
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  formatDuration,
  GUIDE_POS_MAX,
  GUIDE_POS_MIN,
  LINE_HEIGHT_MAX,
  LINE_HEIGHT_MIN,
  MARGIN_X_MAX,
  MARGIN_X_MIN,
  sanitizeTeleprompterSettings,
  SPEED_MAX,
  SPEED_MIN,
  stepSpeed,
} from './engine';

describe('teleprompter 纯逻辑引擎', () => {
  it('准确统计中英文混排讲稿字数、段落与预估朗读时长', () => {
    const empty = analyzeScript('   \n  ');
    expect(empty).toEqual({
      cjkChars: 0,
      latinWords: 0,
      effectiveWords: 0,
      totalChars: 0,
      paragraphs: 0,
      estimatedReadingSeconds: 0,
    });

    const mixed = analyzeScript('你好世界\n\nHello FengTools 2026');
    expect(mixed.cjkChars).toBe(4);
    expect(mixed.latinWords).toBe(3);
    expect(mixed.effectiveWords).toBe(7);
    expect(mixed.paragraphs).toBe(2);
    expect(mixed.estimatedReadingSeconds).toBeGreaterThan(0);

    // 210 个汉字按 210 字/分钟估算应精确为 60 秒
    const exactOneMin = analyzeScript('测'.repeat(210), 210, 140);
    expect(exactOneMin.estimatedReadingSeconds).toBe(60);
  });

  it('按字号、行距、页边距与滚速合理预估完整滚动耗时', () => {
    expect(
      estimateScrollDurationSeconds('', { fontSize: 44, lineHeight: 1.6, speed: 60, marginX: 10 }),
    ).toBe(0);

    const script = '这是一段用于测试提词器滚动时长的标准中文讲稿。\n'.repeat(12);
    const slow = estimateScrollDurationSeconds(
      script,
      { fontSize: 44, lineHeight: 1.6, speed: 40, marginX: 10 },
      960,
    );
    const fast = estimateScrollDurationSeconds(
      script,
      { fontSize: 44, lineHeight: 1.6, speed: 120, marginX: 10 },
      960,
    );
    const bigFont = estimateScrollDurationSeconds(
      script,
      { fontSize: 72, lineHeight: 1.6, speed: 40, marginX: 10 },
      960,
    );

    expect(slow).toBeGreaterThan(fast);
    expect(bigFont).toBeGreaterThan(slow);
  });

  it('所有控制参数边界夹取、方向键调速与持久化清理安全可靠', () => {
    expect(clampFontSize(5)).toBe(FONT_SIZE_MIN);
    expect(clampFontSize(500)).toBe(FONT_SIZE_MAX);
    expect(clampLineHeight(0.5)).toBe(LINE_HEIGHT_MIN);
    expect(clampLineHeight(5)).toBe(LINE_HEIGHT_MAX);
    expect(clampSpeed(1)).toBe(SPEED_MIN);
    expect(clampSpeed(999)).toBe(SPEED_MAX);
    expect(clampMarginX(-10)).toBe(MARGIN_X_MIN);
    expect(clampMarginX(80)).toBe(MARGIN_X_MAX);
    expect(clampGuidePosition(0)).toBe(GUIDE_POS_MIN);
    expect(clampGuidePosition(99)).toBe(GUIDE_POS_MAX);

    expect(stepSpeed(SPEED_MAX, 20)).toBe(SPEED_MAX);
    expect(stepSpeed(SPEED_MIN, -20)).toBe(SPEED_MIN);
    expect(stepSpeed(60, 10)).toBe(70);

    const sanitized = sanitizeTeleprompterSettings({
      script: '自定义演讲词',
      fontSize: 999,
      lineHeight: Number.NaN,
      speed: -50,
      marginX: 50,
      mirrored: true,
      showGuide: false,
      guidePosition: 100,
    });
    expect(sanitized.script).toBe('自定义演讲词');
    expect(sanitized.fontSize).toBe(FONT_SIZE_MAX);
    expect(sanitized.speed).toBe(SPEED_MIN);
    expect(sanitized.marginX).toBe(MARGIN_X_MAX);
    expect(sanitized.mirrored).toBe(true);
    expect(sanitized.showGuide).toBe(false);
    expect(sanitized.guidePosition).toBe(GUIDE_POS_MAX);
  });

  it('滚动进度与中文时长格式化边界正确', () => {
    expect(computeScrollProgress(0, 0)).toBe(0);
    expect(computeScrollProgress(250, 500)).toBe(50);
    expect(computeScrollProgress(999, 500)).toBe(100);

    expect(formatDuration(0)).toBe('0 秒');
    expect(formatDuration(45)).toBe('45 秒');
    expect(formatDuration(120)).toBe('2 分');
    expect(formatDuration(125)).toBe('2 分 5 秒');
  });
});
