/** 手持弹幕纯逻辑：设置收敛、文字宽度估算与滚动时长（速度 → 秒）。 */

export interface MarqueeSettings {
  text: string;
  fontSize: number;
  /** 滚动速度，单位 px/s */
  speed: number;
  textColor: string;
  backgroundColor: string;
  ledDots: boolean;
}

export const LED_MARQUEE_STORAGE_KEY = 'fengtools:led-marquee';
export const MARQUEE_FONT_MIN = 20;
export const MARQUEE_FONT_MAX = 240;
export const MARQUEE_SPEED_MIN = 30;
export const MARQUEE_SPEED_MAX = 400;

export const DEFAULT_MARQUEE_SETTINGS: MarqueeSettings = {
  text: '小枫工具箱 · FengTools',
  fontSize: 96,
  speed: 160,
  textColor: '#FFD54A',
  backgroundColor: '#080808',
  ledDots: true,
};

export const MARQUEE_TEXT_PRESETS: readonly string[] = [
  '小枫工具箱 · FengTools',
  '生日快乐！',
  '等你下课',
  '加油！你是最棒的',
  'FENGTOOLS 2026',
] as const;

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

export function sanitizeMarqueeSettings(raw: unknown): MarqueeSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_MARQUEE_SETTINGS };
  const source = raw as Record<string, unknown>;
  return {
    text: typeof source.text === 'string' ? source.text.slice(0, 200) : DEFAULT_MARQUEE_SETTINGS.text,
    fontSize: Math.round(clamp(Number(source.fontSize), MARQUEE_FONT_MIN, MARQUEE_FONT_MAX, DEFAULT_MARQUEE_SETTINGS.fontSize)),
    speed: Math.round(clamp(Number(source.speed), MARQUEE_SPEED_MIN, MARQUEE_SPEED_MAX, DEFAULT_MARQUEE_SETTINGS.speed)),
    textColor:
      typeof source.textColor === 'string' && HEX_COLOR.test(source.textColor)
        ? source.textColor.toUpperCase()
        : DEFAULT_MARQUEE_SETTINGS.textColor,
    backgroundColor:
      typeof source.backgroundColor === 'string' && HEX_COLOR.test(source.backgroundColor)
        ? source.backgroundColor.toUpperCase()
        : DEFAULT_MARQUEE_SETTINGS.backgroundColor,
    ledDots: source.ledDots !== false,
  };
}

/** 估算文字像素宽度：中日韩全角 ≈ 1em，ASCII 拉丁 ≈ 0.62em，空格 ≈ 0.35em。 */
export function estimateMarqueeTextWidth(text: string, fontSize: number): number {
  let units = 0;
  for (const char of text) {
    if (char === ' ') units += 0.35;
    else if (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/.test(char)) units += 1;
    else units += 0.62;
  }
  return units * Math.max(1, fontSize);
}

/** 滚动一次（从右侧进入、完全从左侧离开）所需秒数；速度越快时长越短。 */
export function marqueeDurationSeconds(
  text: string,
  fontSize: number,
  speed: number,
  viewportWidth = 1200,
): number {
  const safeSpeed = clamp(speed, MARQUEE_SPEED_MIN, MARQUEE_SPEED_MAX, DEFAULT_MARQUEE_SETTINGS.speed);
  const width =
    estimateMarqueeTextWidth(text, clamp(fontSize, MARQUEE_FONT_MIN, MARQUEE_FONT_MAX, DEFAULT_MARQUEE_SETTINGS.fontSize)) +
    Math.max(1, viewportWidth);
  return Math.min(240, Math.max(2, width / safeSpeed));
}

/** 供 UI 直接生成 CSS animation 字符串。 */
export function marqueeAnimationDuration(
  text: string,
  fontSize: number,
  speed: number,
  viewportWidth = 1200,
): string {
  return `${marqueeDurationSeconds(text, fontSize, speed, viewportWidth).toFixed(2)}s`;
}
