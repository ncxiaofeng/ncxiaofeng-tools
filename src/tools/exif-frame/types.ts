import type { ExifSnapshot } from './engine/exifParser';
import type { TemplateId } from './templates';

export type FieldKey =
  | 'make'
  | 'model'
  | 'lens'
  | 'focalLength'
  | 'aperture'
  | 'shutter'
  | 'iso'
  | 'dateTime'
  | 'signature'
  | 'location';

export interface FieldOverride {
  visible: boolean;
  override: string;
}

export type Overrides = Record<FieldKey, FieldOverride>;

export type OutputFormat = 'png' | 'jpeg';

export interface ToolSettings {
  template: TemplateId;
  overrides: Overrides;
  use35mm: boolean;
  stripGps: boolean;
  logo: string;
  format: OutputFormat;
  quality: number;
  safeScale: boolean;
}

export interface QueueItem {
  id: string;
  file: File;
  name: string;
  bytes: Uint8Array;
  exif: ExifSnapshot;
  preview: CanvasImageSource | null;
  width: number;
  height: number;
  error?: string;
}

export const FIELD_LABELS: Record<FieldKey, string> = {
  make: '品牌',
  model: '机型',
  lens: '镜头',
  focalLength: '焦距',
  aperture: '光圈',
  shutter: '快门',
  iso: 'ISO',
  dateTime: '拍摄日期',
  signature: '签名 / 副标题',
  location: '拍摄地点',
};

export const FIELD_KEYS: readonly FieldKey[] = [
  'make', 'model', 'lens', 'focalLength', 'aperture', 'shutter', 'iso', 'dateTime', 'signature', 'location',
];

export function defaultOverrides(): Overrides {
  return {
    make: { visible: true, override: '' },
    model: { visible: true, override: '' },
    lens: { visible: false, override: '' },
    focalLength: { visible: true, override: '' },
    aperture: { visible: true, override: '' },
    shutter: { visible: true, override: '' },
    iso: { visible: true, override: '' },
    dateTime: { visible: false, override: '' },
    signature: { visible: false, override: '' },
    location: { visible: false, override: '' },
  };
}

export function defaultSettings(): ToolSettings {
  return {
    template: 'dark-gallery',
    overrides: defaultOverrides(),
    use35mm: false,
    stripGps: true,
    logo: 'auto',
    format: 'jpeg',
    quality: 98,
    safeScale: false,
  };
}
