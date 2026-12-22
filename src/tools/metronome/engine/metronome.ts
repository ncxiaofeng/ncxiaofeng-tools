/** 专业节拍器纯逻辑：BPM 夹紧、Tap Tempo、拍号与强弱拍。 */

export const BPM_MIN = 30;
export const BPM_MAX = 240;
export const METRONOME_STORAGE_KEY = 'fengtools:metronome';

export type TimeSignatureId = '2/4' | '3/4' | '4/4' | '6/8';

export interface TimeSignature {
  id: TimeSignatureId;
  beatsPerBar: number;
  beatUnit: 4 | 8;
  label: string;
}

export const TIME_SIGNATURES: readonly TimeSignature[] = [
  { id: '2/4', beatsPerBar: 2, beatUnit: 4, label: '2/4' },
  { id: '3/4', beatsPerBar: 3, beatUnit: 4, label: '3/4' },
  { id: '4/4', beatsPerBar: 4, beatUnit: 4, label: '4/4' },
  { id: '6/8', beatsPerBar: 6, beatUnit: 8, label: '6/8' },
] as const;

export const TIME_SIGNATURE_MAP: Readonly<Record<TimeSignatureId, TimeSignature>> = Object.fromEntries(
  TIME_SIGNATURES.map((signature) => [signature.id, signature]),
) as Record<TimeSignatureId, TimeSignature>;

export interface MetronomeSettings {
  bpm: number;
  signature: TimeSignatureId;
  /** 0..1 */
  volume: number;
  sound: boolean;
}

export const DEFAULT_METRONOME_SETTINGS: MetronomeSettings = {
  bpm: 120,
  signature: '4/4',
  volume: 0.6,
  sound: true,
};

export function clampBpm(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_METRONOME_SETTINGS.bpm;
  return Math.min(BPM_MAX, Math.max(BPM_MIN, Math.round(value)));
}

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_METRONOME_SETTINGS.volume;
  return Math.min(1, Math.max(0, value));
}

export function sanitizeMetronomeSettings(raw: unknown): MetronomeSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_METRONOME_SETTINGS };
  const source = raw as Record<string, unknown>;
  const signature = TIME_SIGNATURES.some((item) => item.id === source.signature)
    ? (source.signature as TimeSignatureId)
    : DEFAULT_METRONOME_SETTINGS.signature;
  return {
    bpm: clampBpm(Number(source.bpm)),
    signature,
    volume: clampVolume(Number(source.volume)),
    sound: source.sound !== false,
  };
}

/** 相邻两拍间隔（毫秒）。 */
export function beatIntervalMs(bpm: number): number {
  return 60000 / clampBpm(bpm);
}

/** 拍号内的拍点循环：0 → 1 → … → beatsPerBar - 1 → 0。 */
export function nextBeat(current: number, beatsPerBar: number): number {
  const safeBeats = Number.isFinite(beatsPerBar) && beatsPerBar > 0 ? Math.floor(beatsPerBar) : 1;
  const safeCurrent = Number.isFinite(current) ? Math.floor(current) : 0;
  return (((safeCurrent + 1) % safeBeats) + safeBeats) % safeBeats;
}

export type BeatAccent = 'strong' | 'medium' | 'weak';

/**
 * 强弱拍区分：
 * - 每小节第 1 拍为强拍；
 * - 6/8 的第 4 拍为次强拍（复拍子两个重音）；
 * - 其余为弱拍。
 */
export function beatAccentLevel(beatIndex: number, signatureId: TimeSignatureId): BeatAccent {
  const signature = TIME_SIGNATURE_MAP[signatureId] ?? TIME_SIGNATURE_MAP['4/4'];
  const index = ((Math.floor(beatIndex) % signature.beatsPerBar) + signature.beatsPerBar) % signature.beatsPerBar;
  if (index === 0) return 'strong';
  if (signature.beatUnit === 8 && index === 3) return 'medium';
  return 'weak';
}

export const ACCENT_GAIN: Readonly<Record<BeatAccent, number>> = {
  strong: 1,
  medium: 0.68,
  weak: 0.4,
};

/**
 * Tap Tempo：取最近 maxIntervals 个间隔的算术平均并换算 BPM，最后夹紧到 30–240。
 * 少于两次点击返回 null；非正 / 非有限间隔自动忽略。
 */
export function tapTempo(taps: readonly number[], maxIntervals = 6): number | null {
  if (!Array.isArray(taps) || taps.length < 2) return null;
  const recent = taps.slice(-(Math.max(1, Math.floor(maxIntervals)) + 1));
  const intervals: number[] = [];
  for (let index = 1; index < recent.length; index += 1) {
    const interval = recent[index]! - recent[index - 1]!;
    if (Number.isFinite(interval) && interval > 0) intervals.push(interval);
  }
  if (intervals.length === 0) return null;
  const average = intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length;
  if (!Number.isFinite(average) || average <= 0) return null;
  return clampBpm(60000 / average);
}

/** 节拍灯当前应亮起的拍点；未运行时由 UI 传入 -1。 */
export function isBeatLit(beatIndex: number, activeBeat: number): boolean {
  return activeBeat >= 0 && beatIndex === activeBeat;
}
