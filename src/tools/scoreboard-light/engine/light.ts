import {
  createScoreboardState,
  sanitizeScoreboardState,
  type ScoreboardState,
} from './scoreboard';

/** 记分牌 / 补光灯组合状态与色温换算纯逻辑。 */

export type ScoreboardLightMode = 'scoreboard' | 'light';
export type LightSource = 'kelvin' | 'custom';

export interface LightSettings {
  source: LightSource;
  /** 色温，2700–6500 K */
  kelvin: number;
  /** 自定义柔光色 #RRGGBB */
  customColor: string;
  /** 亮度，10–100（百分比） */
  brightness: number;
}

export const KELVIN_MIN = 2700;
export const KELVIN_MAX = 6500;
export const BRIGHTNESS_MIN = 10;
export const BRIGHTNESS_MAX = 100;
export const SCOREBOARD_LIGHT_STORAGE_KEY = 'fengtools:scoreboard-light';

export const DEFAULT_LIGHT_SETTINGS: LightSettings = {
  source: 'kelvin',
  kelvin: 5000,
  customColor: '#FFE4C4',
  brightness: 90,
};

export interface ScoreboardLightState {
  mode: ScoreboardLightMode;
  scoreboard: ScoreboardState;
  light: LightSettings;
}

export const DEFAULT_SCOREBOARD_LIGHT_STATE: ScoreboardLightState = {
  mode: 'scoreboard',
  scoreboard: createScoreboardState(),
  light: DEFAULT_LIGHT_SETTINGS,
};

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function clampKelvin(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_LIGHT_SETTINGS.kelvin;
  return Math.min(KELVIN_MAX, Math.max(KELVIN_MIN, Math.round(value)));
}

export function clampBrightness(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_LIGHT_SETTINGS.brightness;
  return Math.min(BRIGHTNESS_MAX, Math.max(BRIGHTNESS_MIN, Math.round(value)));
}

export function sanitizeLightSettings(raw: unknown): LightSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_LIGHT_SETTINGS };
  const source = raw as Record<string, unknown>;
  return {
    source: source.source === 'custom' ? 'custom' : 'kelvin',
    kelvin: clampKelvin(Number(source.kelvin)),
    customColor:
      typeof source.customColor === 'string' && HEX_COLOR.test(source.customColor)
        ? source.customColor.toUpperCase()
        : DEFAULT_LIGHT_SETTINGS.customColor,
    brightness: clampBrightness(Number(source.brightness)),
  };
}

export function sanitizeScoreboardLightState(raw: unknown): ScoreboardLightState {
  if (!raw || typeof raw !== 'object') {
    return {
      mode: 'scoreboard',
      scoreboard: createScoreboardState(),
      light: { ...DEFAULT_LIGHT_SETTINGS },
    };
  }
  const source = raw as Record<string, unknown>;
  return {
    mode: source.mode === 'light' ? 'light' : 'scoreboard',
    scoreboard: sanitizeScoreboardState(source.scoreboard),
    light: sanitizeLightSettings(source.light),
  };
}

/** 色温（K）→ sRGB（0–255）。采用常见的黑体辐射近似，仅用于补光色。 */
export function kelvinToRgb(kelvin: number): { r: number; g: number; b: number } {
  const temp = clampKelvin(kelvin) / 100;
  let red: number;
  let green: number;
  let blue: number;

  if (temp <= 66) {
    red = 255;
    green = 99.4708025861 * Math.log(temp) - 161.1195681661;
    blue = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    red = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    green = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    blue = 255;
  }

  const toByte = (value: number) => Math.min(255, Math.max(0, Math.round(value)));
  return { r: toByte(red), g: toByte(green), b: toByte(blue) };
}

export function kelvinToHex(kelvin: number): string {
  const rgb = kelvinToRgb(kelvin);
  return `#${[rgb.r, rgb.g, rgb.b].map((value) => value.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** 当前补光灯应显示的颜色（色温模式实时换算，自定义模式直接用柔光色）。 */
export function lightColorHex(settings: LightSettings): string {
  if (settings.source === 'custom') {
    return HEX_COLOR.test(settings.customColor) ? settings.customColor.toUpperCase() : DEFAULT_LIGHT_SETTINGS.customColor;
  }
  return kelvinToHex(settings.kelvin);
}

/** 用黑色遮罩模拟亮度降低：亮度 100% → 0，亮度 10% → 0.9。 */
export function brightnessOverlayAlpha(brightness: number): number {
  return 1 - clampBrightness(brightness) / 100;
}
