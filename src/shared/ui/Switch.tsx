export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** 可见文本；与 ariaLabel 同时存在时以 ariaLabel 作为无障碍名，避免重复标签。 */
  label?: string;
  /** 仅用于无障碍命名，不渲染可见文本（外部已有单行标签时使用）。 */
  ariaLabel?: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, ariaLabel, disabled = false }: SwitchProps) {
  return (
    <label className="inline-flex items-center gap-2.5 text-sm text-ink-soft">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={ariaLabel ?? label}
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
