import { describe, expect, it } from 'vitest';
import {
  DEFAULT_METRONOME_SETTINGS,
  beatAccentLevel,
  beatIntervalMs,
  clampBpm,
  nextBeat,
  sanitizeMetronomeSettings,
  tapTempo,
} from './metronome';

describe('metronome 纯逻辑', () => {
  it('Tap Tempo 按最近点击间隔均值计算 BPM', () => {
    expect(tapTempo([0, 600, 1200])).toBe(100);
    expect(tapTempo([0, 500, 1000, 1500])).toBe(120);
    expect(tapTempo([0, 500, 1000, 1600], 2)).toBe(109);
  });

  it('Tap Tempo 仅使用最近 maxIntervals 个间隔', () => {
    expect(tapTempo([0, 300, 600, 1600, 2600], 2)).toBe(60);
    expect(tapTempo([0, 1000, 2000, 2100], 1)).toBe(240);
  });

  it('Tap Tempo 夹紧到 30–240 BPM', () => {
    expect(tapTempo([0, 100, 200])).toBe(240);
    expect(tapTempo([0, 10000])).toBe(30);
    expect(tapTempo([0, 250])).toBe(240);
    expect(tapTempo([0, 3000])).toBe(30);
  });

  it('Tap Tempo 对不足两次点击或非法间隔返回 null', () => {
    expect(tapTempo([])).toBeNull();
    expect(tapTempo([1000])).toBeNull();
    expect(tapTempo([1000, 1000])).toBeNull();
    expect(tapTempo([0, Number.NaN])).toBeNull();
  });

  it('拍号拍点循环与拍间隔换算', () => {
    expect(nextBeat(0, 4)).toBe(1);
    expect(nextBeat(3, 4)).toBe(0);
    expect(nextBeat(5, 6)).toBe(0);
    expect(nextBeat(-1, 4)).toBe(0);
    expect(beatIntervalMs(120)).toBe(500);
    expect(beatIntervalMs(60)).toBe(1000);
    expect(beatIntervalMs(240)).toBe(250);
  });

  it('强弱拍区分：每小节第 1 拍为强拍，6/8 第 4 拍为次强拍', () => {
    expect(beatAccentLevel(0, '4/4')).toBe('strong');
    expect(beatAccentLevel(2, '4/4')).toBe('weak');
    expect(beatAccentLevel(0, '6/8')).toBe('strong');
    expect(beatAccentLevel(3, '6/8')).toBe('medium');
    expect(beatAccentLevel(1, '6/8')).toBe('weak');
    expect(beatAccentLevel(6, '6/8')).toBe('strong');
    expect(beatAccentLevel(0, '2/4')).toBe('strong');
  });

  it('BPM 夹紧到 30–240', () => {
    expect(clampBpm(10)).toBe(30);
    expect(clampBpm(999)).toBe(240);
    expect(clampBpm(120.4)).toBe(120);
    expect(clampBpm(Number.NaN)).toBe(DEFAULT_METRONOME_SETTINGS.bpm);
  });

  it('设置收敛处理非法值', () => {
    expect(sanitizeMetronomeSettings(null)).toEqual(DEFAULT_METRONOME_SETTINGS);
    expect(
      sanitizeMetronomeSettings({ bpm: 500, signature: '7/8', volume: 5, sound: 'no' }),
    ).toEqual({ bpm: 240, signature: '4/4', volume: 1, sound: true });
    expect(
      sanitizeMetronomeSettings({ bpm: 60, signature: '6/8', volume: -1, sound: false }),
    ).toEqual({ bpm: 60, signature: '6/8', volume: 0, sound: false });
  });
});
