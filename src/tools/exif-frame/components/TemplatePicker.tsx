import { TEMPLATE_IDS, type TemplateId } from '../templates/geometry';
import { pointerGlowLeave, pointerGlowMove } from '../../../shared/hooks/usePointerGlow';

export interface TemplatePickerProps {
  value: TemplateId;
  onChange: (value: TemplateId) => void;
}

const TEMPLATE_META: Record<TemplateId, { name: string; hint: string; swatch: string }> = {
  'pro-bar-dark': { name: '专业底栏 · 暗黑', hint: '经典三段式 · 默认', swatch: '#000000' },
  'pro-bar-light': { name: '专业底栏 · 纯白', hint: '浅色三段式 · 红线', swatch: '#ffffff' },
  'dark-gallery': { name: '极简暗黑画廊', hint: '居中双行 · 品牌加粗', swatch: '#000000' },
  'classic-white': { name: '经典纯白相框', hint: '左机型 · 右品牌标', swatch: '#ffffff' },
  'glass-float': { name: '毛玻璃悬浮卡片', hint: '模糊底衬 · 圆角', swatch: '#12161e' },
  'polaroid-film': { name: '胶片拍立得', hint: '米白相纸 · 宽下巴', swatch: '#f4f0e6' },
  // 兼容 WP-2 旧 ID；不在新版选择器中展示。
  'leica-bar': { name: '极简底栏', hint: '三边无框 · 红线', swatch: '#f4f4f2' },
};

/** 6 套高定模板选择器：卡片带克制的局部跟手微光与 1px Rim Light。 */
export function TemplatePicker({ value, onChange }: TemplatePickerProps) {
  return (
    <section className="rounded-[var(--radius-card)]">
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="text-[13px] font-semibold text-ink">相框模板</h2>
        <span className="font-mono text-[10px] text-ink-faint">短边自适应</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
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
              onPointerMove={pointerGlowMove}
              onPointerLeave={pointerGlowLeave}
              className={`pointer-glow flex items-center gap-2 rounded-[var(--radius-control)] border px-2.5 py-2 text-left transition-natural ${
                active
                  ? 'border-accent bg-accent-soft'
                  : 'border-line bg-surface hover:border-line-strong'
              }`}
            >
              <span
                className="h-9 w-9 shrink-0 rounded-[6px] border border-line shadow-[var(--rim-light)]"
                style={{ background: meta.swatch }}
              />
              <span className="min-w-0">
                <span className="block truncate text-[11px] font-medium text-ink">{meta.name}</span>
                <span className="block truncate font-mono text-[9px] text-ink-faint">{meta.hint}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
