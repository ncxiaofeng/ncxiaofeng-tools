/**
 * 演讲镜像提词器纯逻辑引擎：
 * - 参数边界夹取与持久化配置收敛
 * - 中英文混合讲稿字数与自然朗读时长预估
 * - 基于字号、行距、滚速与视口宽度的完整滚动耗时估算
 * - 滚速步进与进度归一化
 */

export interface TeleprompterSettings {
  script: string;
  fontSize: number;
  lineHeight: number;
  speed: number;
  marginX: number;
  mirrored: boolean;
  showGuide: boolean;
  guidePosition: number;
  countdown: boolean;
}

export interface ScriptAnalysis {
  cjkChars: number;
  latinWords: number;
  effectiveWords: number;
  totalChars: number;
  paragraphs: number;
  estimatedReadingSeconds: number;
}

export const TELEPROMPTER_STORAGE_KEY = 'fengtools:teleprompter';

export const FONT_SIZE_MIN = 24;
export const FONT_SIZE_MAX = 96;
export const LINE_HEIGHT_MIN = 1.2;
export const LINE_HEIGHT_MAX = 2.4;
export const SPEED_MIN = 15;
export const SPEED_MAX = 260;
export const MARGIN_X_MIN = 0;
export const MARGIN_X_MAX = 24;
export const GUIDE_POS_MIN = 20;
export const GUIDE_POS_MAX = 65;

export const DEFAULT_SCRIPT = `各位朋友大家好，欢迎来到今天的分享现场。

在使用演讲镜像提词器时，你可以把讲稿直接粘贴到编辑框里，根据视线距离自由调节字号、行距、页边距与滚动速度。

如果你搭配了分光镜硬件提词器，只需点击「水平镜像」，文字便会瞬间左右翻转，经由玻璃反射后清晰正显。

试着按下空格键开始或暂停滚动，使用键盘上、下方向键在演讲途中微调滚速，或者点击右上角进入全屏专注提词模式。

放慢呼吸，保持微笑，眼神直视镜头——现在，开始你的精彩表达吧！`;

export const DEFAULT_TELEPROMPTER_SETTINGS: TeleprompterSettings = {
  script: DEFAULT_SCRIPT,
  fontSize: 44,
  lineHeight: 1.65,
  speed: 65,
  marginX: 10,
  mirrored: false,
  showGuide: true,
  guidePosition: 34,
  countdown: false,
};

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

export function clampFontSize(value: number): number {
  return Math.round(clampNumber(value, FONT_SIZE_MIN, FONT_SIZE_MAX, DEFAULT_TELEPROMPTER_SETTINGS.fontSize));
}

export function clampLineHeight(value: number): number {
  const clamped = clampNumber(
    value,
    LINE_HEIGHT_MIN,
    LINE_HEIGHT_MAX,
    DEFAULT_TELEPROMPTER_SETTINGS.lineHeight,
  );
  return Math.round(clamped * 20) / 20;
}

export function clampSpeed(value: number): number {
  return Math.round(clampNumber(value, SPEED_MIN, SPEED_MAX, DEFAULT_TELEPROMPTER_SETTINGS.speed));
}

export function clampMarginX(value: number): number {
  return Math.round(clampNumber(value, MARGIN_X_MIN, MARGIN_X_MAX, DEFAULT_TELEPROMPTER_SETTINGS.marginX));
}

export function clampGuidePosition(value: number): number {
  return Math.round(
    clampNumber(value, GUIDE_POS_MIN, GUIDE_POS_MAX, DEFAULT_TELEPROMPTER_SETTINGS.guidePosition),
  );
}

/** 方向键实时调速（步长默认 10 px/s，自动夹取至合法区间）。 */
export function stepSpeed(currentSpeed: number, delta: number): number {
  return clampSpeed(currentSpeed + delta);
}

/** 持久化配置安全收敛。 */
export function sanitizeTeleprompterSettings(raw: unknown): TeleprompterSettings {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_TELEPROMPTER_SETTINGS };
  const rec = raw as Record<string, unknown>;
  return {
    script: typeof rec.script === 'string' ? rec.script.slice(0, 100_000) : DEFAULT_SCRIPT,
    fontSize:
      typeof rec.fontSize === 'number'
        ? clampFontSize(rec.fontSize)
        : DEFAULT_TELEPROMPTER_SETTINGS.fontSize,
    lineHeight:
      typeof rec.lineHeight === 'number'
        ? clampLineHeight(rec.lineHeight)
        : DEFAULT_TELEPROMPTER_SETTINGS.lineHeight,
    speed:
      typeof rec.speed === 'number' ? clampSpeed(rec.speed) : DEFAULT_TELEPROMPTER_SETTINGS.speed,
    marginX:
      typeof rec.marginX === 'number'
        ? clampMarginX(rec.marginX)
        : DEFAULT_TELEPROMPTER_SETTINGS.marginX,
    mirrored: Boolean(rec.mirrored),
    showGuide: typeof rec.showGuide === 'boolean' ? rec.showGuide : true,
    guidePosition:
      typeof rec.guidePosition === 'number'
        ? clampGuidePosition(rec.guidePosition)
        : DEFAULT_TELEPROMPTER_SETTINGS.guidePosition,
    countdown: Boolean(rec.countdown),
  };
}

/**
 * 统计讲稿字数与自然口播朗读时长：
 * - 中文按 210 字/分钟估算；
 * - 英文/数字词按 140 词/分钟估算。
 */
export function analyzeScript(
  script: string,
  cjkCharsPerMin = 210,
  latinWordsPerMin = 140,
): ScriptAnalysis {
  const trimmed = script.trim();
  if (!trimmed) {
    return {
      cjkChars: 0,
      latinWords: 0,
      effectiveWords: 0,
      totalChars: 0,
      paragraphs: 0,
      estimatedReadingSeconds: 0,
    };
  }

  const cjkMatches = trimmed.match(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g);
  const cjkChars = cjkMatches ? cjkMatches.length : 0;

  // 提取拉丁单词与数字串（剔除 CJK 后按空白与标点分割）
  const latinOnly = trimmed.replace(/[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/g, ' ');
  const latinMatches = latinOnly.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g);
  const latinWords = latinMatches ? latinMatches.length : 0;

  const effectiveWords = cjkChars + latinWords;
  const totalChars = trimmed.replace(/\s+/g, '').length;
  const paragraphs = trimmed
    .split(/\r?\n\s*\r?\n|\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean).length;

  const cjkSec = (cjkChars / Math.max(1, cjkCharsPerMin)) * 60;
  const latinSec = (latinWords / Math.max(1, latinWordsPerMin)) * 60;
  const estimatedReadingSeconds = Math.ceil(cjkSec + latinSec);

  return {
    cjkChars,
    latinWords,
    effectiveWords,
    totalChars,
    paragraphs,
    estimatedReadingSeconds,
  };
}

/**
 * 依据讲稿字符宽度、字号、行距、滚动速度和有效宽度估算完整滚动耗时（秒）。
 * 中文/全角按 1.0em 估算，ASCII 按 0.56em 估算。
 */
export function estimateScrollDurationSeconds(
  script: string,
  settings: Pick<TeleprompterSettings, 'fontSize' | 'lineHeight' | 'speed' | 'marginX'>,
  viewportWidth = 960,
): number {
  const trimmed = script.trim();
  if (!trimmed) return 0;

  const fontSize = clampFontSize(settings.fontSize);
  const lineHeight = clampLineHeight(settings.lineHeight);
  const speed = clampSpeed(settings.speed);
  const marginX = clampMarginX(settings.marginX);

  const usableWidth = Math.max(180, viewportWidth * (1 - (marginX * 2) / 100));
  const lines = trimmed.split(/\r?\n/);

  let visualLines = 0;
  for (const line of lines) {
    if (!line.trim()) {
      visualLines += 0.7;
      continue;
    }
    let widthPx = 0;
    for (const ch of line) {
      widthPx += ch.charCodeAt(0) > 255 ? fontSize : fontSize * 0.56;
    }
    visualLines += Math.max(1, Math.ceil(widthPx / usableWidth));
  }

  const estimatedPixelHeight = visualLines * fontSize * lineHeight;
  return Math.max(1, Math.round(estimatedPixelHeight / speed));
}

/** 归一化滚动百分比（0–100）。 */
export function computeScrollProgress(scrollTop: number, maxScroll: number): number {
  if (!Number.isFinite(scrollTop) || !Number.isFinite(maxScroll) || maxScroll <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((scrollTop / maxScroll) * 100)));
}

/** 将秒数格式化为可读中文时长（如 1 分 25 秒、42 秒）。 */
export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds));
  if (safe === 0) return '0 秒';
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins === 0) return `${secs} 秒`;
  if (secs === 0) return `${mins} 分`;
  return `${mins} 分 ${secs} 秒`;
}
