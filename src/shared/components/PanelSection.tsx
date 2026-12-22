import type { ReactNode } from 'react';

export interface PanelSectionProps {
  title: string;
  hint?: string;
  children: ReactNode;
}

/** 参数控制栏的分组容器：统一 12–13px 字号、1px Rim Light 与呼吸感间距。 */
export function PanelSection({ title, hint, children }: PanelSectionProps) {
  return (
    <section className="surface-card rounded-[var(--radius-card)] p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-[13px] font-semibold tracking-tight text-ink">{title}</h2>
        {hint && <span className="font-mono text-[11px] text-ink-faint">{hint}</span>}
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}
