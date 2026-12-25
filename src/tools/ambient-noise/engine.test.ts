import { describe, expect, it } from 'vitest';
import {
  advanceCountdown,
  applyScenePreset,
  computeFadeMultiplier,
  computeNormalizedChannelGains,
  countActiveChannels,
  DEFAULT_MIXER_SETTINGS,
  detectActivePreset,
  formatTimerSeconds,
  generateNoiseBufferSamples,
  sanitizeMixerSettings,
  SCENE_PRESETS,
  SOUND_IDS,
} from './engine';

function createDeterministicRng(seed = 42): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('ambient-noise 纯逻辑与声学包络引擎', () => {
  it('6 种声景与 4 套场景预设应用、检测与持久化脏数据收敛正确', () => {
    expect(SOUND_IDS).toHaveLength(6);
    expect(SCENE_PRESETS).toHaveLength(4);

    for (const preset of SCENE_PRESETS) {
      const applied = applyScenePreset(DEFAULT_MIXER_SETTINGS, preset.id);
      expect(detectActivePreset(applied)).toBe(preset.id);
      expect(countActiveChannels(applied)).toBeGreaterThan(0);
    }

    const sanitized = sanitizeMixerSettings({
      masterVolume: 5,
      masterMuted: false,
      timerMinutes: 999,
      fadeSeconds: 1,
      channels: {
        rain: { volume: -2, muted: false },
        ocean: { volume: Number.NaN, muted: true },
      },
    });
    expect(sanitized.masterVolume).toBe(1);
    expect(sanitized.timerMinutes).toBe(240);
    expect(sanitized.fadeSeconds).toBe(3);
    expect(sanitized.channels.rain.volume).toBe(0);
    expect(sanitized.channels.ocean.volume).toBe(0);
    expect(sanitized.channels.ocean.muted).toBe(true);
  });

  it('余弦渐弱包络与定时倒计时推进严格单调且边界准确', () => {
    expect(computeFadeMultiplier(null, 15)).toBe(1);
    expect(computeFadeMultiplier(30, 15)).toBe(1);
    expect(computeFadeMultiplier(15, 15)).toBe(1);
    expect(computeFadeMultiplier(7.5, 15)).toBeCloseTo(0.5, 6);
    expect(computeFadeMultiplier(0, 15)).toBe(0);
    expect(computeFadeMultiplier(-5, 15)).toBe(0);

    // 淡出窗口内随剩余时间减少单调下降
    const at12 = computeFadeMultiplier(12, 15);
    const at6 = computeFadeMultiplier(6, 15);
    const at2 = computeFadeMultiplier(2, 15);
    expect(at12).toBeGreaterThan(at6);
    expect(at6).toBeGreaterThan(at2);
    expect(at2).toBeGreaterThan(0);

    const step1 = advanceCountdown(16, 2, 15);
    expect(step1.remaining).toBe(14);
    expect(step1.fading).toBe(true);
    expect(step1.finished).toBe(false);
    expect(step1.fadeMultiplier).toBeLessThan(1);

    const stepEnd = advanceCountdown(1, 2, 15);
    expect(stepEnd.remaining).toBe(0);
    expect(stepEnd.finished).toBe(true);
    expect(stepEnd.fadeMultiplier).toBe(0);

    expect(formatTimerSeconds(0)).toBe('00:00');
    expect(formatTimerSeconds(65)).toBe('01:05');
    expect(formatTimerSeconds(3661)).toBe('01:01:01');
  });

  it('多轨混音增益归一化：暂停/静音归零，满载防削波不超过安全阈值', () => {
    const paused = computeNormalizedChannelGains(DEFAULT_MIXER_SETTINGS, false, 1);
    for (const id of SOUND_IDS) {
      expect(paused[id]).toBe(0);
    }

    const mutedMaster = computeNormalizedChannelGains(
      { ...DEFAULT_MIXER_SETTINGS, masterMuted: true },
      true,
      1,
    );
    for (const id of SOUND_IDS) {
      expect(mutedMaster[id]).toBe(0);
    }

    // 所有 6 轨全开 100% 时总增益应被软限幅保护，且每轨均在 [0, 1]
    const allMax = sanitizeMixerSettings({
      masterVolume: 1,
      masterMuted: false,
      channels: Object.fromEntries(SOUND_IDS.map((id) => [id, { volume: 1, muted: false }])),
    });
    const maxGains = computeNormalizedChannelGains(allMax, true, 1);
    const sum = SOUND_IDS.reduce((acc, id) => acc + maxGains[id], 0);
    expect(sum).toBeLessThanOrEqual(1.150001);
    for (const id of SOUND_IDS) {
      expect(maxGains[id]).toBeGreaterThan(0);
      expect(maxGains[id]).toBeLessThanOrEqual(1);
    }
  });

  it('4 种声景 PCM 样本生成器样本均在 [-1, 1] 范围内且无 NaN', () => {
    const kinds = ['pink', 'brown', 'rain-drops', 'fire-crackle'] as const;
    for (const kind of kinds) {
      const samples = generateNoiseBufferSamples(kind, 4096, createDeterministicRng(2026));
      expect(samples.length).toBe(4096);
      let maxAbs = 0;
      for (let i = 0; i < samples.length; i += 1) {
        const s = samples[i]!;
        expect(Number.isFinite(s)).toBe(true);
        expect(s).toBeGreaterThanOrEqual(-1);
        expect(s).toBeLessThanOrEqual(1);
        if (Math.abs(s) > maxAbs) maxAbs = Math.abs(s);
      }
      expect(maxAbs).toBeGreaterThan(0);
    }
    expect(() => generateNoiseBufferSamples('pink', -1)).toThrow(RangeError);
  });
});
