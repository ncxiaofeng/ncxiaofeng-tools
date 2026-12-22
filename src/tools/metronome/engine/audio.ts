import { ACCENT_GAIN, type BeatAccent } from './metronome';

/** 零外部音频文件的节拍器音源：Web Audio 振荡器 + 短包络，环境不支持时安全降级。 */

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const audioWindow = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const Constructor = audioWindow.AudioContext ?? audioWindow.webkitAudioContext;
  return typeof Constructor === 'function' ? Constructor : null;
}

export function isMetronomeAudioSupported(): boolean {
  return getAudioContextConstructor() !== null;
}

let sharedContext: AudioContext | null = null;

/** 惰性创建并复用 AudioContext；失败返回 null。 */
export function getOrCreateAudioContext(): AudioContext | null {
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

export function resumeAudioContext(context: AudioContext): void {
  try {
    if (context.state === 'suspended' && typeof context.resume === 'function') {
      void context.resume().catch(() => undefined);
    }
  } catch {
    // 忽略自动播放策略 / 已关闭上下文
  }
}

/** 在指定 AudioContext 时间点合成一次节拍音（强 / 次强 / 弱拍使用不同音高与音量）。 */
export function playMetronomeClick(
  context: AudioContext,
  time: number,
  accent: BeatAccent,
  volume: number,
): boolean {
  try {
    const safeVolume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0;
    const gainValue = 0.32 * ACCENT_GAIN[accent] * safeVolume;
    if (gainValue <= 0) return true;
    const frequency = accent === 'strong' ? 1568 : accent === 'medium' ? 1174.66 : 880;

    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'triangle';
    oscillator.frequency.setValueAtTime(frequency, time);
    oscillator.frequency.exponentialRampToValueAtTime(frequency * 0.72, time + 0.055);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainValue), time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.065);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(time);
    oscillator.stop(time + 0.075);
    return true;
  } catch {
    return false;
  }
}
