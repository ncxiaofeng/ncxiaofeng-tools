import type { HTMLAttributes } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export function Card({ interactive = false, className = '', ...rest }: CardProps) {
  return (
    <div
      className={`surface-card rounded-[var(--radius-card)] ${interactive ? 'transition-natural hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-panel)]' : ''} ${className}`}
      {...rest}
    />
  );
}
