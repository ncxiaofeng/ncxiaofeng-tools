/** 图片编辑器纯几何与滤镜字符串计算（脱离 DOM 可单测）。 */

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface EditorFilters {
  brightness: number;
  contrast: number;
  saturate: number;
  grayscale: number;
  sepia: number;
}

export const DEFAULT_FILTERS: EditorFilters = {
  brightness: 100,
  contrast: 100,
  saturate: 100,
  grayscale: 0,
  sepia: 0,
};

export interface CropPreset {
  id: string;
  label: string;
  /** null 表示自由比例 */
  ratio: number | null;
}

export const CROP_PRESETS: readonly CropPreset[] = [
  { id: 'free', label: '自由', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
  { id: '3:4', label: '3:4', ratio: 3 / 4 },
  { id: '4:5', label: '4:5', ratio: 4 / 5 },
];

export function orientedSize(width: number, height: number, rotation: number): { width: number; height: number } {
  return Math.abs(rotation % 180) === 90
    ? { width: height, height: width }
    : { width, height };
}

export function filterCss(filters: EditorFilters): string {
  return [
    `brightness(${filters.brightness}%)`,
    `contrast(${filters.contrast}%)`,
    `saturate(${filters.saturate}%)`,
    `grayscale(${filters.grayscale}%)`,
    `sepia(${filters.sepia}%)`,
  ].join(' ');
}

/** 在画布范围内居中放置符合指定比例的最大裁剪框。 */
export function fitCropToRatio(width: number, height: number, ratio: number | null): CropRect {
  if (ratio === null || !Number.isFinite(ratio) || ratio <= 0) {
    return { x: 0, y: 0, width, height };
  }
  let cropWidth = width;
  let cropHeight = width / ratio;
  if (cropHeight > height) {
    cropHeight = height;
    cropWidth = height * ratio;
  }
  cropWidth = Math.max(1, Math.round(cropWidth));
  cropHeight = Math.max(1, Math.round(cropHeight));
  return {
    x: Math.floor((width - cropWidth) / 2),
    y: Math.floor((height - cropHeight) / 2),
    width: cropWidth,
    height: cropHeight,
  };
}

export function clampCrop(crop: CropRect, boundsWidth: number, boundsHeight: number, ratio: number | null): CropRect {
  const minSize = Math.min(16, boundsWidth, boundsHeight);
  let width = Math.max(minSize, Math.min(Math.round(crop.width), boundsWidth));
  let height = Math.max(minSize, Math.min(Math.round(crop.height), boundsHeight));
  if (ratio !== null && ratio > 0) {
    height = Math.max(minSize, Math.round(width / ratio));
    if (height > boundsHeight) {
      height = boundsHeight;
      width = Math.round(height * ratio);
    }
    width = Math.max(minSize, Math.min(width, boundsWidth));
  }
  const x = Math.max(0, Math.min(Math.round(crop.x), boundsWidth - width));
  const y = Math.max(0, Math.min(Math.round(crop.y), boundsHeight - height));
  return { x, y, width, height };
}
