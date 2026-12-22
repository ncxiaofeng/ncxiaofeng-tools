import type { ReactNode } from 'react';

type Tone = 'neutral' | 'accent' | 'success' | 'muted';

const TONES: Record<Tone, string> = {
  neutral: 'bg-elevated text-ink-soft border-line',
  accent: 'bg-accent-soft text-accent border-transparent',
  success: 'bg-elevated text-ink border-line',
  muted: 'bg-transparent text-ink-faint border-line',
};

export interface BadgeProps {
  tone?: Tone;
  dot?: boolean;
  children: ReactNode;
  className?: string;
}

export function Badge({ tone = 'neutral', dot = false, children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-1 text-[11px] font-medium leading-none tracking-wide transition-natural ${TONES[tone]} ${className}`}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  );
}
