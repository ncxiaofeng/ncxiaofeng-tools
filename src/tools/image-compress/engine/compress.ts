/** 图片压缩纯计算逻辑：等比缩放尺寸、节省比例与 MozJPEG 编码参数。 */

export interface ScaledSize {
  width: number;
  height: number;
}

/** 按最大宽/高等比缩放（0 或 undefined 表示不限制），输出整数像素且不小于 1。 */
export function computeScaledSize(
  width: number,
  height: number,
  maxWidth?: number,
  maxHeight?: number,
): ScaledSize {
  const w = Math.max(1, Math.floor(width));
  const h = Math.max(1, Math.floor(height));
  const limitW = maxWidth && maxWidth > 0 ? Math.floor(maxWidth) : Infinity;
  const limitH = maxHeight && maxHeight > 0 ? Math.floor(maxHeight) : Infinity;
  const scale = Math.min(1, limitW / w, limitH / h);
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

/** 节省百分比（正数表示缩小，负数表示变大）。 */
export function savingsPercent(originalBytes: number, compressedBytes: number): number {
  if (originalBytes <= 0) return 0;
  return ((originalBytes - compressedBytes) / originalBytes) * 100;
}

export interface CompressJpegOptions {
  quality: number;
  baseline: boolean;
  arithmetic: boolean;
  progressive: boolean;
  optimize_coding: boolean;
  smoothing: number;
  color_space: number;
  quant_table: number;
  trellis_multipass: boolean;
  trellis_opt_zero: boolean;
  trellis_opt_table: boolean;
  trellis_loops: number;
  auto_subsample: boolean;
  chroma_subsample: number;
  separate_chroma_quality: boolean;
  chroma_quality: number;
}

/** MozJPEG WASM 编码参数（10–100 画质；高画质保持 4:4:4）。 */
export function buildCompressJpegOptions(quality: number): CompressJpegOptions {
  const q = Math.min(100, Math.max(10, Math.round(quality)));
  return {
    quality: q,
    baseline: false,
    arithmetic: false,
    progressive: true,
    optimize_coding: true,
    smoothing: 0,
    color_space: 3, // YCbCr
    quant_table: 3,
    trellis_multipass: false,
    trellis_opt_zero: false,
    trellis_opt_table: false,
    trellis_loops: 1,
    auto_subsample: false,
    chroma_subsample: q >= 90 ? 0 : 2,
    separate_chroma_quality: false,
    chroma_quality: q,
  };
}
