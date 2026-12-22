import { TEMPLATE_IDS, type TemplateId } from '../templates/geometry';

export interface TemplatePickerProps {
  value: TemplateId;
  onChange: (value: TemplateId) => void;
}

const TEMPLATE_META: Record<TemplateId, { name: string; hint: string; swatch: string }> = {
  'dark-gallery': { name: '暗黑画廊', hint: '纯黑 · 底部双行', swatch: '#000000' },
  'classic-white': { name: '经典纯白', hint: '左机型 · 右参数', swatch: '#ffffff' },
  'leica-bar': { name: '极简底栏', hint: '三边无框 · 红线', swatch: '#f4f4f2' },
  'glass-float': { name: '毛玻璃悬浮', hint: '模糊底衬 · 圆角', swatch: '#12161e' },
  'polaroid-film': { name: '拍立得胶片', hint: '米白 · 宽下巴', swatch: '#f4f0e6' },
};

/** 5 套高定模板选择器。 */
export function TemplatePicker({ value, onChange }: TemplatePickerProps) {
  return (
    <section className="surface-card rounded-[var(--radius-card)] p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink">相框模板</h2>
        <span className="font-mono text-[10px] text-ink-faint">短边自适应</span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {TEMPLATE_IDS.map((id) => {
          const meta = TEMPLATE_META[id];
          const active = id === value;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(id)}
              className={`flex items-center gap-3 rounded-[var(--radius-control)] border px-3 py-2.5 text-left transition-natural ${
                active ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong'
              }`}
            >
              <span
                className="h-8 w-8 shrink-0 rounded-[6px] border border-line"
                style={{ background: meta.swatch }}
              />
              <span className="min-w-0">
                <span className="block text-[12px] font-medium text-ink">{meta.name}</span>
                <span className="block font-mono text-[10px] text-ink-faint">{meta.hint}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
