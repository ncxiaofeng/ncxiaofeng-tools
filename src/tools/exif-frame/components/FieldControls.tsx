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

const CORE_KEYS: readonly FieldKey[] = ['focalLength', 'aperture', 'shutter', 'iso'];
const OTHER_KEYS = FIELD_KEYS.filter((key) => !CORE_KEYS.includes(key));

function FieldRow({
  fieldKey,
  value,
  override,
  onChange,
}: {
  fieldKey: FieldKey;
  value: string;
  override: Overrides[FieldKey];
  onChange: (key: FieldKey, patch: Partial<Overrides[FieldKey]>) => void;
}) {
  const label = FIELD_LABELS[fieldKey];
  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between gap-1.5">
        <span className="truncate text-[12px] font-medium text-ink">{label}</span>
        <Switch
          checked={override.visible}
          onChange={(visible) => onChange(fieldKey, { visible })}
          ariaLabel={`显示${label}`}
        />
      </div>
      <input
        type="text"
        value={override.override}
        aria-label={`覆写${label}`}
        placeholder={value || '未检测到'}
        onChange={(event) => onChange(fieldKey, { override: event.target.value })}
        className="h-9 w-full rounded-[var(--radius-control)] border border-line bg-surface px-2.5 text-[13px] tabular-nums text-ink placeholder:text-ink-faint focus:border-accent focus:outline-none"
      />
    </div>
  );
}

/** 紧凑参数覆写网格：核心 4 项 2 列并排，其余单行排列，标签与迷你开关同行。 */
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
    <section>
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <SlidersHorizontal size={15} strokeWidth={1.8} />
          参数字段
        </div>
        <span className="text-[11px] text-ink-faint">EXIF · 可覆写</span>
      </div>

      <div className="mb-3 flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-elevated px-3 py-2">
        <span className="text-[12px] text-ink-soft">使用 35mm 等效焦距</span>
        <Switch
          checked={use35mm}
          onChange={onUse35mmChange}
          ariaLabel="使用 35mm 等效焦距"
        />
      </div>

      <div className="grid grid-cols-2 gap-x-2.5 gap-y-2.5">
        {CORE_KEYS.map((key) => (
          <FieldRow
            key={key}
            fieldKey={key}
            value={values[key]}
            override={overrides[key]}
            onChange={onChange}
          />
        ))}
      </div>

      <div className="mt-3 space-y-2.5 border-t border-line pt-3">
        {OTHER_KEYS.map((key) => (
          <FieldRow
            key={key}
            fieldKey={key}
            value={values[key]}
            override={overrides[key]}
            onChange={onChange}
          />
        ))}
      </div>
    </section>
  );
}
