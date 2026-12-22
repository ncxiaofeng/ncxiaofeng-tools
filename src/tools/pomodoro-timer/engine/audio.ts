/**
 * 零外部音频文件的 Web Audio 合成：
 * - 清脆双音提示音（振荡器 + 包络）
 * - 白噪音 / 粉红噪音 / 布朗噪音（实时生成 PCM，循环播放）
 * 任何不支持 AudioContext 的环境都安全降级为空操作。
 */

export type NoiseType = 'white' | 'pink' | 'brown';
export type RandomSource = () => number;
export type ChimeKind = 'focus' | 'break';

export interface NoiseLoop {
  stop: () => void;
  setVolume: (volume: number) => void;
}

const clampSample = (value: number): number => Math.max(-1, Math.min(1, value));
const clampVolume = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;

/** 生成噪声 PCM 样本。纯函数，可注入随机源进行单测。 */
export function generateNoiseSamples(
  type: NoiseType,
  length: number,
  rng: RandomSource = Math.random,
): Float32Array {
  if (!Number.isInteger(length) || length < 0) throw new RangeError('样本长度必须是非负整数');
  const samples = new Float32Array(length);
  if (type === 'white') {
    for (let index = 0; index < length; index += 1) {
      samples[index] = clampSample(rng() * 2 - 1);
    }
    return samples;
  }
  if (type === 'pink') {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let index = 0; index < length; index += 1) {
      const white = rng() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      samples[index] = clampSample(pink * 0.18);
    }
    return samples;
  }
  // brown：白噪声积分 + 泄漏
  let last = 0;
  for (let index = 0; index < length; index += 1) {
    const white = rng() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    samples[index] = clampSample(last * 3.5);
  }
  return samples;
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const audioWindow = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Constructor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
  return typeof Constructor === 'function' ? Constructor : null;
}

/** 当前环境是否支持 Web Audio（不创建 AudioContext，避免无意义占用）。 */
export function isAudioSupported(): boolean {
  return getAudioContextConstructor() !== null;
}

let sharedContext: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  if (sharedContext) return sharedContext;
  const Constructor = getAudioContextConstructor();
  if (!Constructor) return null;
  try {
    sharedContext = new Constructor();
    return sharedContext;
  } catch {
    return null;
  }
}

function resumeContext(context: AudioContext): void {
  try {
    if (context.state === 'suspended' && typeof context.resume === 'function') {
      void context.resume().catch(() => undefined);
    }
  } catch {
    // 忽略浏览器自动播放策略导致的中断
  }
}

/**
 * 在用户手势（点击开始 / 开关声音）中提前创建并恢复 AudioContext，
 * 避免倒计时结束时才创建而被浏览器自动播放策略拦截。
 */
export function primeAudio(): boolean {
  const context = getSharedAudioContext();
  if (!context) return false;
  resumeContext(context);
  return true;
}

export function createNoiseBuffer(
  context: AudioContext,
  type: NoiseType,
  seconds = 2,
  rng: RandomSource = Math.random,
): AudioBuffer {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0.25, Math.min(10, seconds)) : 2;
  const sampleRate = context.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * safeSeconds));
  const buffer = context.createBuffer(1, length, sampleRate);
  const samples = generateNoiseSamples(type, length, rng);
  buffer.getChannelData(0).set(samples);
  return buffer;
}

/** 播放双音提示音；返回是否成功创建/触发。 */
export function playChime(kind: ChimeKind = 'focus'): boolean {
  const context = getSharedAudioContext();
  if (!context) return false;
  try {
    resumeContext(context);
    const notes = kind === 'focus' ? [880, 1318.51] : [1174.66, 880];
    const startAt = context.currentTime + 0.02;
    notes.forEach((frequency, index) => {
      const start = startAt + index * 0.16;
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.45);
    });
    return true;
  } catch {
    return false;
  }
}

/** 启动循环噪音；不支持 Web Audio 时返回 null（调用方据此降级）。 */
export function startNoiseLoop(type: NoiseType, volume = 0.35): NoiseLoop | null {
  const context = getSharedAudioContext();
  if (!context) return null;
  try {
    resumeContext(context);
    const source = context.createBufferSource();
    source.buffer = createNoiseBuffer(context, type, 2);
    source.loop = true;
    const gain = context.createGain();
    gain.gain.value = clampVolume(volume);
    source.connect(gain);
    gain.connect(context.destination);
    source.start();
    let stopped = false;
    return {
      stop: () => {
        if (stopped) return;
        stopped = true;
        try {
          source.stop();
          source.disconnect();
          gain.disconnect();
        } catch {
          // 已停止或上下文关闭时忽略
        }
      },
      setVolume: (nextVolume: number) => {
        try {
          gain.gain.value = clampVolume(nextVolume);
        } catch {
          // 忽略
        }
      },
    };
  } catch {
    return null;
  }
}
