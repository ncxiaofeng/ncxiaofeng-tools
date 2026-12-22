import { composeCameraTitle, type ExifSnapshot } from './engine/exifParser';
import type { DisplayFields } from './templates';
import type { Overrides } from './types';

/** 把 EXIF 快照 + 逐项开关 / 覆写合成为最终绘图字段（纯函数）。 */
export function composeDisplayFields(
  exif: ExifSnapshot,
  overrides: Overrides,
  use35mm: boolean,
): DisplayFields {
  const visible = (key: keyof Overrides) => overrides[key]?.visible ?? false;
  const value = (key: keyof Overrides, fallback: string) => {
    const override = overrides[key]?.override?.trim();
    return override ? override : fallback;
  };

  const make = value('make', exif.make);
  const model = value('model', exif.model);
  let modelLine = '';
  if (visible('model') && visible('make')) modelLine = composeCameraTitle(make, model);
  else if (visible('model')) modelLine = model;
  else if (visible('make')) modelLine = make;

  const focal = visible('focalLength')
    ? value('focalLength', use35mm && exif.focalLength35 ? exif.focalLength35 : exif.focalLength)
    : '';
  const aperture = visible('aperture') ? value('aperture', exif.aperture) : '';
  const shutter = visible('shutter') ? value('shutter', exif.shutter) : '';
  const iso = visible('iso') ? value('iso', exif.iso) : '';
  const paramsLine = [focal, aperture, shutter, iso].filter(Boolean).join('  ');

  return {
    modelLine,
    paramsLine,
    lensLine: visible('lens') ? value('lens', exif.lens) : '',
    dateLine: visible('dateTime') ? value('dateTime', exif.dateTime) : '',
    signature: visible('signature') ? value('signature', '') : '',
    location: visible('location') ? value('location', '') : '',
    brand: make,
    rawMake: exif.rawMake || make,
  };
}
