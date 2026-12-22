import { describe, expect, it } from 'vitest';
import {
  generateNoiseSamples,
  isAudioSupported,
  playChime,
  startNoiseLoop,
  type NoiseType,
} from './audio';
import {
  LONG_BREAK_INTERVAL,
  POMODORO_MODES,
  completedInCycle,
  cyclePosition,
  formatPomodoroTime,
  getPomodoroSeconds,
  nextPomodoroMode,
  pomodoroProgress,
} from './pomodoro';

const createRng = (seed = 123456789) => {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
};

describe('pomodoro-timer 模式与循环逻辑', () => {
  it('专注 25 分钟、短休 5 分钟、长休 15 分钟', () => {
    expect(POMODORO_MODES.map((mode) => mode.id)).toEqual(['focus', 'short-break', 'long-break']);
    expect(getPomodoroSeconds('focus')).toBe(1500);
    expect(getPomodoroSeconds('short-break')).toBe(300);
    expect(getPomodoroSeconds('long-break')).toBe(900);
    expect(LONG_BREAK_INTERVAL).toBe(4);
  });

  it('每 4 次专注进入长休，其余进入短休，休息结束回到专注', () => {
    expect(nextPomodoroMode('focus', 1)).toBe('short-break');
    expect(nextPomodoroMode('focus', 3)).toBe('short-break');
    expect(nextPomodoroMode('focus', 4)).toBe('long-break');
    expect(nextPomodoroMode('focus', 8)).toBe('long-break');
    expect(nextPomodoroMode('focus', 0)).toBe('short-break');
    expect(nextPomodoroMode('short-break', 4)).toBe('focus');
    expect(nextPomodoroMode('long-break', 4)).toBe('focus');
    expect(nextPomodoroMode('focus', 4, 0)).toBe('short-break');
  });

  it('循环位置与当前循环完成数', () => {
    expect(cyclePosition(0)).toBe(1);
    expect(cyclePosition(3)).toBe(4);
    expect(cyclePosition(4)).toBe(1);
    expect(completedInCycle(0)).toBe(0);
    expect(completedInCycle(3)).toBe(3);
    expect(completedInCycle(4)).toBe(0);
    expect(completedInCycle(-1)).toBe(0);
  });

  it('时间格式化与进度边界', () => {
    expect(formatPomodoroTime(1500)).toBe('25:00');
    expect(formatPomodoroTime(65)).toBe('01:05');
    expect(formatPomodoroTime(0)).toBe('00:00');
    expect(formatPomodoroTime(-10)).toBe('00:00');
    expect(formatPomodoroTime(Number.NaN)).toBe('00:00');
    expect(pomodoroProgress(1500, 1500)).toBe(0);
    expect(pomodoroProgress(0, 1500)).toBe(1);
    expect(pomodoroProgress(750, 1500)).toBe(0.5);
    expect(pomodoroProgress(100, 0)).toBe(0);
  });
});

describe('pomodoro-timer Web Audio 合成', () => {
  it('三种噪声 PCM 样本均在 [-1, 1] 内且非 NaN', () => {
    const noiseTypes: NoiseType[] = ['white', 'pink', 'brown'];
    for (const type of noiseTypes) {
      const samples = generateNoiseSamples(type, 4096, createRng());
      expect(samples).toHaveLength(4096);
      expect(samples.some((sample) => sample !== 0)).toBe(true);
      for (const sample of samples) {
        expect(Number.isFinite(sample)).toBe(true);
        expect(sample).toBeGreaterThanOrEqual(-1);
        expect(sample).toBeLessThanOrEqual(1);
      }
    }
    expect(generateNoiseSamples('white', 0)).toHaveLength(0);
    expect(() => generateNoiseSamples('white', -1)).toThrow();
  });

  it('不同随机源可重复生成相同噪声', () => {
    const first = generateNoiseSamples('pink', 256, createRng(42));
    const second = generateNoiseSamples('pink', 256, createRng(42));
    expect(Array.from(first)).toEqual(Array.from(second));
  });

  it('无 AudioContext 的环境优雅降级而不抛错', () => {
    expect(typeof isAudioSupported()).toBe('boolean');
    expect(() => playChime('focus')).not.toThrow();
    expect(() => playChime('break')).not.toThrow();
    const loop = startNoiseLoop('white', 0.3);
    expect(loop === null || typeof loop.stop === 'function').toBe(true);
    loop?.stop();
  });
});
