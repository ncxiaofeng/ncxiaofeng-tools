/**
 * 专注白噪音混音台纯逻辑引擎：
 * - 6 种声景定义（细雨、海浪、壁炉噼啪、林间微风、粉红噪音、深棕噪音）
 * - 4 套精选场景预设（雨夜书房 / 海岸冥想 / 深度编码 / 篝火露营）
 * - 预设与混音配置归一化、持久化清理
 * - 定时渐弱关闭（余弦淡出包络）与响度均衡纯函数
 * - 确定性可测的噪声 / 雨滴 / 噼啪 PCM 样本生成器
 */

export type SoundId = 'rain' | 'ocean' | 'fireplace' | 'wind' | 'pink' | 'brown';

export type PresetId = 'rainy-study' | 'coastal-meditation' | 'deep-coding' | 'campfire-camp';

export interface SoundMeta {
  id: SoundId;
  name: string;
  subtitle: string;
  baseGain: number;
}

export interface ChannelState {
  volume: number;
  muted: boolean;
}

export interface MixerSettings {
  masterVolume: number;
  masterMuted: boolean;
  channels: Record<SoundId, ChannelState>;
  timerMinutes: number;
  fadeSeconds: number;
}

export interface ScenePreset {
  id: PresetId;
  name: string;
  description: string;
  volumes: Record<SoundId, number>;
}

export type RandomSource = () => number;

export const AMBIENT_STORAGE_KEY = 'fengtools:ambient-noise';
export const DEFAULT_FADE_SECONDS = 15;
export const TIMER_PRESETS = [0, 15, 30, 45, 60, 90] as const;

export const SOUNDS: readonly SoundMeta[] = [
  { id: 'rain', name: '细雨', subtitle: '窗檐绵密细雨与轻滴', baseGain: 0.55 },
  { id: 'ocean', name: '海浪', subtitle: '缓慢潮汐与深沉浪涌', baseGain: 0.6 },
  { id: 'fireplace', name: '壁炉噼啪', subtitle: '温暖炭火与木柴轻爆', baseGain: 0.58 },
  { id: 'wind', name: '林间微风', subtitle: '穿过树冠的低频气流', baseGain: 0.5 },
  { id: 'pink', name: '粉红噪音', subtitle: '柔和均衡 -3dB/oct 遮蔽', baseGain: 0.42 },
  { id: 'brown', name: '深棕噪音', subtitle: '低沉包裹 -6dB/oct 专注', baseGain: 0.52 },
] as const;

export const SOUND_IDS: readonly SoundId[] = SOUNDS.map((s) => s.id);

export const SOUND_MAP: Readonly<Record<SoundId, SoundMeta>> = Object.fromEntries(
  SOUNDS.map((s) => [s.id, s]),
) as Record<SoundId, SoundMeta>;

export const SCENE_PRESETS: readonly ScenePreset[] = [
  {
    id: 'rainy-study',
    name: '雨夜书房',
    description: '细雨叩窗配壁炉暖意，适合沉浸阅读与写作',
    volumes: { rain: 0.72, ocean: 0, fireplace: 0.38, wind: 0.12, pink: 0.14, brown: 0 },
  },
  {
    id: 'coastal-meditation',
    name: '海岸冥想',
    description: '绵长潮汐叠加微风与低频底衬，舒缓思绪',
    volumes: { rain: 0, ocean: 0.78, fireplace: 0, wind: 0.36, pink: 0, brown: 0.18 },
  },
  {
    id: 'deep-coding',
    name: '深度编码',
    description: '粉红与深棕噪音稳定遮蔽人声干扰，点缀细雨',
    volumes: { rain: 0.24, ocean: 0, fireplace: 0, wind: 0, pink: 0.42, brown: 0.58 },
  },
  {
    id: 'campfire-camp',
    name: '篝火露营',
    description: '林间夜风与噼啪柴火声，静谧松弛',
    volumes: { rain: 0, ocean: 0, fireplace: 0.76, wind: 0.46, pink: 0, brown: 0.16 },
  },
] as const;

export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, Math.round(value * 100) / 100));
}

export function clampTimerMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) return 0;
  return Math.max(0, Math.min(240, Math.round(minutes)));
}

export function clampFadeSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_FADE_SECONDS;
  return Math.max(3, Math.min(60, Math.round(seconds)));
}

export function createDefaultSettings(): MixerSettings {
  const preset = SCENE_PRESETS[0]!;
  const channels = Object.fromEntries(
    SOUND_IDS.map((id) => [id, { volume: preset.volumes[id], muted: false }]),
  ) as Record<SoundId, ChannelState>;

  return {
    masterVolume: 0.75,
    masterMuted: false,
    channels,
    timerMinutes: 0,
    fadeSeconds: DEFAULT_FADE_SECONDS,
  };
}

export const DEFAULT_MIXER_SETTINGS: MixerSettings = createDefaultSettings();

/** 持久化状态安全收敛，防止脏数据导致 NaN 或非法音轨键。 */
export function sanitizeMixerSettings(raw: unknown): MixerSettings {
  const fallback = createDefaultSettings();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;
  const rawChannels =
    obj.channels && typeof obj.channels === 'object'
      ? (obj.channels as Record<string, unknown>)
      : {};

  const channels = Object.fromEntries(
    SOUND_IDS.map((id) => {
      const entry = rawChannels[id];
      if (entry && typeof entry === 'object') {
        const rec = entry as Record<string, unknown>;
        return [
          id,
          {
            volume: typeof rec.volume === 'number' ? clampUnit(rec.volume) : fallback.channels[id].volume,
            muted: Boolean(rec.muted),
          },
        ];
      }
      return [id, { ...fallback.channels[id] }];
    }),
  ) as Record<SoundId, ChannelState>;

  return {
    masterVolume:
      typeof obj.masterVolume === 'number' ? clampUnit(obj.masterVolume) : fallback.masterVolume,
    masterMuted: Boolean(obj.masterMuted),
    channels,
    timerMinutes:
      typeof obj.timerMinutes === 'number'
        ? clampTimerMinutes(obj.timerMinutes)
        : fallback.timerMinutes,
    fadeSeconds:
      typeof obj.fadeSeconds === 'number'
        ? clampFadeSeconds(obj.fadeSeconds)
        : fallback.fadeSeconds,
  };
}

/** 将精选预设应用到当前混音状态（取消各轨静音，保留主音量与定时设置）。 */
export function applyScenePreset(settings: MixerSettings, presetId: PresetId): MixerSettings {
  const preset = SCENE_PRESETS.find((item) => item.id === presetId);
  if (!preset) return settings;

  const channels = Object.fromEntries(
    SOUND_IDS.map((id) => [
      id,
      {
        volume: clampUnit(preset.volumes[id]),
        muted: false,
      },
    ]),
  ) as Record<SoundId, ChannelState>;

  return {
    ...settings,
    masterMuted: false,
    channels,
  };
}

/** 检测当前各轨音量是否精确匹配某套预设。 */
export function detectActivePreset(settings: MixerSettings): PresetId | null {
  for (const preset of SCENE_PRESETS) {
    const matched = SOUND_IDS.every((id) => {
      const ch = settings.channels[id];
      const effective = ch.muted ? 0 : ch.volume;
      return Math.abs(effective - preset.volumes[id]) < 0.015;
    });
    if (matched) return preset.id;
  }
  return null;
}

/**
 * 定时渐弱增益包络（余弦平滑曲线）：
 * - remainingSeconds <= 0 → 0
 * - remainingSeconds >= fadeDurationSeconds → 1
 * - 淡出窗口内平滑沿 0.5 * (1 - cos(pi * t)) 从 1 过渡到 0
 */
export function computeFadeMultiplier(
  remainingSeconds: number | null,
  fadeDurationSeconds = DEFAULT_FADE_SECONDS,
): number {
  if (remainingSeconds === null) return 1;
  if (!Number.isFinite(remainingSeconds) || remainingSeconds <= 0) return 0;
  const fade = Math.max(1, fadeDurationSeconds);
  if (remainingSeconds >= fade) return 1;
  const ratio = remainingSeconds / fade;
  return Math.max(0, Math.min(1, 0.5 * (1 - Math.cos(Math.PI * ratio))));
}

/**
 * 定时倒计时单步推进纯函数。
 * 返回更新后的剩余秒数、是否已结束以及当前是否处于渐弱期。
 */
export function advanceCountdown(
  remainingSeconds: number | null,
  elapsedSeconds: number,
  fadeDurationSeconds = DEFAULT_FADE_SECONDS,
): { remaining: number | null; finished: boolean; fading: boolean; fadeMultiplier: number } {
  if (remainingSeconds === null) {
    return { remaining: null, finished: false, fading: false, fadeMultiplier: 1 };
  }
  const step = Number.isFinite(elapsedSeconds) && elapsedSeconds > 0 ? elapsedSeconds : 0;
  const next = Math.max(0, remainingSeconds - step);
  const finished = next <= 0;
  const fadeMultiplier = computeFadeMultiplier(next, fadeDurationSeconds);
  const fading = !finished && next <= Math.max(1, fadeDurationSeconds);
  return { remaining: next, finished, fading, fadeMultiplier };
}

/**
 * 归一化多轨混音最终增益表：
 * - 单轨采用人耳友好的幂曲线（v^1.5）让低音量更细腻；
 * - 当多轨叠加总响度超过 1.25 时自动施加平滑余量缩减（headroom），防止削波失真。
 */
export function computeNormalizedChannelGains(
  settings: MixerSettings,
  playing: boolean,
  fadeMultiplier = 1,
): Record<SoundId, number> {
  const master =
    !playing || settings.masterMuted
      ? 0
      : Math.pow(clampUnit(settings.masterVolume), 1.35) * Math.max(0, Math.min(1, fadeMultiplier));

  const raw: Record<SoundId, number> = {} as Record<SoundId, number>;
  let sumActive = 0;

  for (const id of SOUND_IDS) {
    const ch = settings.channels[id];
    if (ch.muted || ch.volume <= 0 || master <= 0) {
      raw[id] = 0;
    } else {
      const shaped = Math.pow(clampUnit(ch.volume), 1.5) * SOUND_MAP[id].baseGain;
      raw[id] = shaped;
      sumActive += shaped;
    }
  }

  // 防削波软限幅系数
  const headroom = sumActive > 1.15 ? 1.15 / sumActive : 1;

  const finalGains: Record<SoundId, number> = {} as Record<SoundId, number>;
  for (const id of SOUND_IDS) {
    finalGains[id] = Math.max(0, Math.min(1, raw[id] * headroom * master));
  }
  return finalGains;
}

/** 统计当前有效开启（音量 > 0 且未静音）的声景轨数。 */
export function countActiveChannels(settings: MixerSettings): number {
  return SOUND_IDS.filter((id) => !settings.channels[id].muted && settings.channels[id].volume > 0).length;
}

/** 格式化倒计时 MM:SS 或 HH:MM:SS。 */
export function formatTimerSeconds(totalSeconds: number): string {
  const clamped = Math.max(0, Math.ceil(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(minutes)}:${pad(seconds)}`;
}

const clampSample = (v: number): number => Math.max(-1, Math.min(1, v));

/**
 * 纯函数生成指定声景基础 PCM 样本（可在 Node 无 DOM 环境下进行严格单测）：
 * - pink: Paul Kellet -3dB/oct 粉红噪音
 * - brown: 泄漏积分 -6dB/oct 棕噪音
 * - rain-drops: 稀疏雨滴瞬态点击
 * - fire-crackle: 稀疏木柴噼啪短脉冲
 */
export function generateNoiseBufferSamples(
  kind: 'pink' | 'brown' | 'rain-drops' | 'fire-crackle',
  length: number,
  rng: RandomSource = Math.random,
): Float32Array {
  if (!Number.isInteger(length) || length < 0) {
    throw new RangeError('样本长度必须是非负整数');
  }
  const out = new Float32Array(length);
  if (length === 0) return out;

  if (kind === 'pink') {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = rng() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      out[i] = clampSample(pink * 0.16);
    }
    return out;
  }

  if (kind === 'brown') {
    let last = 0;
    for (let i = 0; i < length; i += 1) {
      const white = rng() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      out[i] = clampSample(last * 3.2);
    }
    return out;
  }

  if (kind === 'rain-drops') {
    let env = 0;
    for (let i = 0; i < length; i += 1) {
      if (rng() < 0.0018) {
        env = 0.35 + rng() * 0.55;
      }
      const white = rng() * 2 - 1;
      out[i] = clampSample(white * env);
      env *= 0.965;
    }
    return out;
  }

  // fire-crackle：稀疏干脆的木柴爆裂微脉冲
  let popEnv = 0;
  for (let i = 0; i < length; i += 1) {
    const r = rng();
    if (r < 0.00055) {
      popEnv = 0.65 + rng() * 0.35;
    } else if (r < 0.0014) {
      popEnv = Math.max(popEnv, 0.25 + rng() * 0.25);
    }
    const burst = (rng() * 2 - 1) * popEnv;
    out[i] = clampSample(burst);
    popEnv *= 0.92;
  }
  return out;
}
