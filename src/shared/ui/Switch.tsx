export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, disabled = false }: SwitchProps) {
  return (
    <label className="inline-flex items-center gap-2.5 text-sm text-ink-soft">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 rounded-[var(--radius-pill)] border transition-natural disabled:opacity-50 ${
          checked ? 'border-transparent bg-accent' : 'border-line bg-elevated'
        }`}
      >
        <span
          className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-surface shadow-sm transition-natural ${
            checked ? 'left-[18px]' : 'left-0.5'
          }`}
        />
      </button>
      {label && <span>{label}</span>}
    </label>
  );
}
