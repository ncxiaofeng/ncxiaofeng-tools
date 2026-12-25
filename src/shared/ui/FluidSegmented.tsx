import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';

export interface FluidSegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
}

export interface FluidSegmentedProps<T extends string> {
  options: readonly FluidSegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** 同一时刻唯一的 layoutId，保证胶囊在分段之间连续形变。 */
  layoutId: string;
  ariaLabel?: string;
  className?: string;
  compact?: boolean;
  /** 选项较多时开启横向滚动且不压缩折行，避免窄屏挤压。 */
  scrollable?: boolean;
}

/** 带 layoutId 弹簧物理阻尼的液态胶囊分段器（尊重 prefers-reduced-motion）。 */
export function FluidSegmented<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  ariaLabel,
  className = '',
  compact = false,
  scrollable = false,
}: FluidSegmentedProps<T>) {
  const reduced = useReducedMotion();
  const transition = reduced
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 420, damping: 32 };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`relative flex items-center gap-0.5 rounded-[var(--radius-pill)] border border-line bg-elevated p-1 ${
        scrollable ? 'filmstrip-scroll max-w-full overflow-x-auto' : 'w-full'
      } ${className}`}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={`relative z-0 rounded-[var(--radius-pill)] text-center font-medium outline-none transition-natural focus-visible:ring-2 focus-visible:ring-accent/60 ${
              scrollable ? 'shrink-0 whitespace-nowrap' : 'flex-1'
            } ${
              compact ? 'px-2.5 py-1.5 text-[12px]' : 'px-3 py-1.5 text-[12px]'
            } ${active ? 'text-ink' : 'text-ink-soft hover:text-ink'}`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 -z-10 rounded-[var(--radius-pill)] border border-line-strong/80 bg-surface shadow-[var(--rim-light)]"
                transition={transition}
              />
            )}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
