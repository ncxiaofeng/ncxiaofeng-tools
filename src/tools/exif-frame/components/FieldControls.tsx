import { SlidersHorizontal } from 'lucide-react';
import { Switch } from '../../../shared/ui';
import type { ExifSnapshot } from '../engine/exifParser';
import { FIELD_KEYS, FIELD_LABELS, type FieldKey, type Overrides } from '../types';

export interface FieldControlsProps {
  exif: ExifSnapshot;
  overrides: Overrides;
  use35mm: boolean;
  onChange: (key: FieldKey, patch: Partial<Overrides[FieldKey]>) => void;
  onUse35mmChange: (value: boolean) => void;
}

/** 逐项显示开关 + 手动覆写；未覆写时显示 EXIF 解析出的格式化值。 */
export function FieldControls({
  exif,
  overrides,
  use35mm,
  onChange,
  onUse35mmChange,
}: FieldControlsProps) {
  const values: Record<FieldKey, string> = {
    make: exif.make,
    model: exif.model,
    lens: exif.lens,
    focalLength: use35mm && exif.focalLength35 ? exif.focalLength35 : exif.focalLength,
    aperture: exif.aperture,
    shutter: exif.shutter,
    iso: exif.iso,
    dateTime: exif.dateTime,
    signature: '',
    location: '',
  };

  return (
    <section className="surface-card rounded-[var(--radius-card)] p-5">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <SlidersHorizontal size={16} strokeWidth={1.8} />
          参数字段
        </div>
        <span className="font-mono text-[10px] text-ink-faint">EXIF · 可覆写</span>
      </div>

      <div className="mb-4 flex items-center justify-between rounded-[var(--radius-control)] bg-elevated px-3 py-2.5">
        <span className="text-[12px] text-ink-soft">使用 35mm 等效焦距</span>
        <Switch
          checked={use35mm}
          onChange={onUse35mmChange}
          label="使用 35mm 等效焦距"
        />
      </div>

      <div className="space-y-3">
        {FIELD_KEYS.map((key) => {
          const override = overrides[key];
          return (
            <div key={key} className="rounded-[var(--radius-control)] border border-line px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-ink">{FIELD_LABELS[key]}</span>
                <Switch
                  checked={override.visible}
                  onChange={(visible) => onChange(key, { visible })}
                  label={`显示${FIELD_LABELS[key]}`}
                />
              </div>
              <input
                type="text"
                value={override.override}
                aria-label={`覆写${FIELD_LABELS[key]}`}
                placeholder={values[key] || '未检测到'}
                onChange={(event) => onChange(key, { override: event.target.value })}
                className="mt-2 h-8 w-full rounded-[var(--radius-control)] border border-line bg-surface px-2.5 font-mono text-[11px] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
