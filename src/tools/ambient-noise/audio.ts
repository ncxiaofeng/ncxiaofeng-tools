/**
 * 纯 Web Audio API 6 轨声景实时程序合成引擎（零外部音频文件，离线秒播）。
 * 在不支持 AudioContext 的环境下静默降级，绝不抛出未捕获异常。
 */

import { generateNoiseBufferSamples, SOUND_IDS, type SoundId } from './engine';

interface TrackGraph {
  gain: GainNode;
  stop: () => void;
}

function getAudioContextCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const ctor = w.AudioContext ?? w.webkitAudioContext;
  return typeof ctor === 'function' ? ctor : null;
}

export function isAmbientAudioSupported(): boolean {
  return getAudioContextCtor() !== null;
}

function makeLoopBuffer(
  ctx: AudioContext,
  kind: 'pink' | 'brown' | 'rain-drops' | 'fire-crackle',
  seconds: number,
): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  // 左右声道独立生成，赋予自然宽广的立体声声场
  buffer.getChannelData(0).set(generateNoiseBufferSamples(kind, length));
  buffer.getChannelData(1).set(generateNoiseBufferSamples(kind, length));
  return buffer;
}

function startBufferSource(ctx: AudioContext, buffer: AudioBuffer): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  src.start();
  return src;
}

export class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private tracks: Partial<Record<SoundId, TrackGraph>> = {};
  private buffers: Partial<Record<'pink' | 'brown' | 'rain-drops' | 'fire-crackle', AudioBuffer>> = {};

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        void this.ctx.resume().catch(() => undefined);
      }
      return this.ctx;
    }
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
      if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        void this.ctx.resume().catch(() => undefined);
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  private getBuffer(
    ctx: AudioContext,
    kind: 'pink' | 'brown' | 'rain-drops' | 'fire-crackle',
    seconds = 4,
  ): AudioBuffer {
    const cached = this.buffers[kind];
    if (cached) return cached;
    const created = makeLoopBuffer(ctx, kind, seconds);
    this.buffers[kind] = created;
    return created;
  }

  private buildTrack(ctx: AudioContext, id: SoundId): TrackGraph {
    const outGain = ctx.createGain();
    outGain.gain.value = 0;
    outGain.connect(ctx.destination);

    const stoppables: Array<AudioScheduledSourceNode> = [];
    const nodes: AudioNode[] = [outGain];

    if (id === 'rain') {
      // 细雨：滤波粉红噪声雨幕 + 高通轻雨滴瞬态
      const bedSrc = startBufferSource(ctx, this.getBuffer(ctx, 'pink', 4));
      const bedFilter = ctx.createBiquadFilter();
      bedFilter.type = 'bandpass';
      bedFilter.frequency.value = 1450;
      bedFilter.Q.value = 0.55;

      const dropSrc = startBufferSource(ctx, this.getBuffer(ctx, 'rain-drops', 5));
      const dropFilter = ctx.createBiquadFilter();
      dropFilter.type = 'highpass';
      dropFilter.frequency.value = 2600;
      const dropGain = ctx.createGain();
      dropGain.gain.value = 0.42;

      bedSrc.connect(bedFilter).connect(outGain);
      dropSrc.connect(dropFilter).connect(dropGain).connect(outGain);
      stoppables.push(bedSrc, dropSrc);
      nodes.push(bedSrc, bedFilter, dropSrc, dropFilter, dropGain);
    } else if (id === 'ocean') {
      // 海浪：低通棕噪 + 0.11Hz 慢速正弦 LFO 同步调制截止频率与潮汐音量
      const src = startBufferSource(ctx, this.getBuffer(ctx, 'brown', 5));
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 380;
      filter.Q.value = 0.8;

      const waveGain = ctx.createGain();
      waveGain.gain.value = 0.68;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.11;

      const lfoFreqDepth = ctx.createGain();
      lfoFreqDepth.gain.value = 230;
      const lfoAmpDepth = ctx.createGain();
      lfoAmpDepth.gain.value = 0.28;

      lfo.connect(lfoFreqDepth).connect(filter.frequency);
      lfo.connect(lfoAmpDepth).connect(waveGain.gain);
      lfo.start();

      src.connect(filter).connect(waveGain).connect(outGain);
      stoppables.push(src, lfo);
      nodes.push(src, filter, waveGain, lfo, lfoFreqDepth, lfoAmpDepth);
    } else if (id === 'fireplace') {
      // 壁炉：低频温暖火焰底鸣 + 稀疏柴火噼啪声
      const rumbleSrc = startBufferSource(ctx, this.getBuffer(ctx, 'brown', 4));
      const rumbleFilter = ctx.createBiquadFilter();
      rumbleFilter.type = 'lowpass';
      rumbleFilter.frequency.value = 210;
      const rumbleGain = ctx.createGain();
      rumbleGain.gain.value = 0.85;

      const crackleSrc = startBufferSource(ctx, this.getBuffer(ctx, 'fire-crackle', 5));
      const crackleFilter = ctx.createBiquadFilter();
      crackleFilter.type = 'bandpass';
      crackleFilter.frequency.value = 2100;
      crackleFilter.Q.value = 1.2;
      const crackleGain = ctx.createGain();
      crackleGain.gain.value = 0.72;

      rumbleSrc.connect(rumbleFilter).connect(rumbleGain).connect(outGain);
      crackleSrc.connect(crackleFilter).connect(crackleGain).connect(outGain);
      stoppables.push(rumbleSrc, crackleSrc);
      nodes.push(rumbleSrc, rumbleFilter, rumbleGain, crackleSrc, crackleFilter, crackleGain);
    } else if (id === 'wind') {
      // 林间微风：谐振带通粉红噪 + 慢速扫频 LFO
      const src = startBufferSource(ctx, this.getBuffer(ctx, 'pink', 5));
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 440;
      filter.Q.value = 2.6;

      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.085;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = 190;
      lfo.connect(lfoDepth).connect(filter.frequency);
      lfo.start();

      src.connect(filter).connect(outGain);
      stoppables.push(src, lfo);
      nodes.push(src, filter, lfo, lfoDepth);
    } else if (id === 'pink') {
      const src = startBufferSource(ctx, this.getBuffer(ctx, 'pink', 4));
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 6000;
      src.connect(filter).connect(outGain);
      stoppables.push(src);
      nodes.push(src, filter);
    } else {
      // brown
      const src = startBufferSource(ctx, this.getBuffer(ctx, 'brown', 4));
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620;
      src.connect(filter).connect(outGain);
      stoppables.push(src);
      nodes.push(src, filter);
    }

    return {
      gain: outGain,
      stop: () => {
        for (const source of stoppables) {
          try {
            source.stop();
          } catch {
            // 已停止忽略
          }
        }
        for (const node of nodes) {
          try {
            node.disconnect();
          } catch {
            // 忽略
          }
        }
      },
    };
  }

  /** 将归一化后的 6 轨增益平滑同步至 Web Audio 管线。 */
  applyGains(gains: Record<SoundId, number>): boolean {
    const hasAnyActive = SOUND_IDS.some((id) => gains[id] > 0.0001);
    if (!hasAnyActive && !this.ctx) {
      return false;
    }

    const ctx = this.ensureContext();
    if (!ctx) return false;

    const now = ctx.currentTime;
    for (const id of SOUND_IDS) {
      const target = Math.max(0, Math.min(1, gains[id]));
      let track = this.tracks[id];
      if (!track && target > 0.0001) {
        try {
          track = this.buildTrack(ctx, id);
          this.tracks[id] = track;
        } catch {
          continue;
        }
      }
      if (track) {
        try {
          track.gain.gain.setTargetAtTime(target, now, 0.045);
        } catch {
          track.gain.gain.value = target;
        }
      }
    }
    return true;
  }

  /** 彻底停止所有音轨并释放节点。 */
  stopAll(): void {
    for (const id of SOUND_IDS) {
      const track = this.tracks[id];
      if (track) {
        track.stop();
        delete this.tracks[id];
      }
    }
  }

  dispose(): void {
    this.stopAll();
    if (this.ctx) {
      try {
        void this.ctx.close().catch(() => undefined);
      } catch {
        // 忽略
      }
      this.ctx = null;
    }
    this.buffers = {};
  }
}
