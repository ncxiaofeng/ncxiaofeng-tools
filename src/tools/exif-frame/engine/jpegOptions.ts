/** MozJPEG 高保真编码参数（4:4:4 无色度子采样）。 */

export interface MozJpegSettings {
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

export const JPEG_QUALITY_MIN = 85;
export const JPEG_QUALITY_DEFAULT = 98;
export const JPEG_QUALITY_MAX = 100;

/**
 * auto_subsample: false + chroma_subsample: 0 即 MozJPEG 的 4:4:4 模式
 * （规范中写作 chroma_subsample: false，语义等价于关闭色度子采样）。
 */
export function buildJpegEncodeOptions(quality = JPEG_QUALITY_DEFAULT): MozJpegSettings {
  const q = Math.min(JPEG_QUALITY_MAX, Math.max(JPEG_QUALITY_MIN, Math.round(quality)));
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
    chroma_subsample: 0,
    separate_chroma_quality: false,
    chroma_quality: q,
  };
}
