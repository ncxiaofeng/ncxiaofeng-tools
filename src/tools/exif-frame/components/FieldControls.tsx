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

/** 逐项显示开关 + 手动覆写；所有开关仅保留单一可见标签，右对齐。 */
export function FieldControls({
  exif,
  overrides,
  use35mm,
  onChange,
  onUse35mmChange,
}: FieldControlsProps) {
  const values: Record<FieldKey, string> = {
    make: exif.rawMake || exif.make,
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
    <section className="surface-card rounded-[var(--radius-card)] p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <SlidersHorizontal size={15} strokeWidth={1.8} />
          参数字段
        </div>
        <span className="font-mono text-[10px] text-ink-faint">EXIF · 可覆写</span>
      </div>

      <div className="mb-3 flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-elevated px-3 py-2">
        <span className="text-[11px] text-ink-soft">使用 35mm 等效焦距</span>
        <Switch
          checked={use35mm}
          onChange={onUse35mmChange}
          ariaLabel="使用 35mm 等效焦距"
        />
      </div>

      <ul className="space-y-2">
        {FIELD_KEYS.map((key) => {
          const override = overrides[key];
          return (
            <li key={key} className="rounded-[var(--radius-control)] border border-line px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-ink">{FIELD_LABELS[key]}</span>
                <Switch
                  checked={override.visible}
                  onChange={(visible) => onChange(key, { visible })}
                  ariaLabel={`显示${FIELD_LABELS[key]}`}
                />
              </div>
              <input
                type="text"
                value={override.override}
                aria-label={`覆写${FIELD_LABELS[key]}`}
                placeholder={values[key] || '未检测到'}
                onChange={(event) => onChange(key, { override: event.target.value })}
                className="mt-1.5 h-8 w-full rounded-[var(--radius-control)] border border-line bg-surface px-2.5 font-mono text-[11px] text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
