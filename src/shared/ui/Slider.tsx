export interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  label?: string;
}

export function Slider({ value, min, max, step = 1, onChange, label }: SliderProps) {
  return (
    <label className="flex flex-col gap-2 text-sm text-ink-soft">
      {label && (
        <span className="flex items-center justify-between">
          <span>{label}</span>
          <span className="font-mono tabular-nums text-ink">{value}</span>
        </span>
      )}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-[var(--radius-pill)] bg-elevated accent-[var(--accent)]"
      />
    </label>
  );
}
