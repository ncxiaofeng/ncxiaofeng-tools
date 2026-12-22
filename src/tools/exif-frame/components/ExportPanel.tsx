import { ShieldCheck, Sparkles } from 'lucide-react';
import { Segmented, Slider, Switch } from '../../../shared/ui';
import type { OutputFormat, ToolSettings } from '../types';

export interface ExportPanelProps {
  settings: ToolSettings;
  onChange: (patch: Partial<ToolSettings>) => void;
  overLimit: boolean;
  outputPixels: string;
  colorSpace: string;
  hasP3: boolean;
  /** 仅移动端或输出 >50MP 时默认展示温和提示；桌面 16–24MP 保持安静。 */
  showSafetyNotice?: boolean;
}

/** 编码 / 隐私 / 广色域 / 可选安全缩放选项。 */
export function ExportPanel({
  settings,
  onChange,
  overLimit,
  outputPixels,
  colorSpace,
  hasP3,
  showSafetyNotice = false,
}: ExportPanelProps) {
  return (
    <section className="surface-card rounded-[var(--radius-card)] p-3.5">
      <div className="mb-2.5 flex items-center justify-between">
        <h2 className="text-[13px] font-semibold text-ink">导出设置</h2>
        <span className="text-[11px] text-ink-faint">LOCAL · WASM</span>
      </div>

      <div className="space-y-3">
        <div>
          <span className="mb-2 block text-[12px] font-medium text-ink-soft">编码格式</span>
          <Segmented<OutputFormat>
            ariaLabel="编码格式"
            className="w-full"
            value={settings.format}
            onChange={(format) => onChange({ format })}
            options={[
              { value: 'jpeg', label: 'JPEG · 4:4:4' },
              { value: 'png', label: 'PNG · 无损' },
            ]}
          />
        </div>

        {settings.format === 'jpeg' && (
          <Slider
            label="JPEG 质量"
            min={85}
            max={100}
            step={1}
            value={settings.quality}
            onChange={(quality) => onChange({ quality })}
          />
        )}

        <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-elevated px-3 py-2">
          <span className="text-[12px] text-ink-soft">剔除 GPS 定位信息</span>
          <Switch
            checked={settings.stripGps}
            onChange={(stripGps) => onChange({ stripGps })}
            ariaLabel="剔除 GPS 定位信息"
          />
        </div>

        <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line px-3 py-2">
          <div className="min-w-0">
            <span className="block text-[12px] font-medium text-ink">安全缩放导出</span>
            <span className="block text-[11px] tabular-nums text-ink-faint">
              {overLimit ? `当前 ${outputPixels} px` : '大图可选 · 默认 1:1'}
            </span>
          </div>
          <Switch
            checked={settings.safeScale}
            onChange={(safeScale) => onChange({ safeScale })}
            ariaLabel="启用安全缩放导出"
          />
        </div>

        {showSafetyNotice && (
          <div className="flex items-start gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2.5 text-[12px] leading-relaxed text-ink-soft">
            <Sparkles size={14} strokeWidth={1.8} className="mt-0.5 shrink-0 text-accent" />
            <span>输出像素较大，导出可能占用较多内存；可按需开启上方的安全缩放。</span>
          </div>
        )}

        <div className="flex items-start gap-2 border-t border-line pt-3 text-[11px] leading-relaxed text-ink-faint">
          <ShieldCheck size={14} strokeWidth={1.8} className="mt-0.5 shrink-0" />
          <span>
            色域：{colorSpace}
            {hasP3 && settings.format === 'jpeg' ? ' · P3 渲染尽力保持' : ''}
            <br />
            EXIF / ICC 以二进制段原样回写，不重新编码元数据。
          </span>
        </div>
      </div>
    </section>
  );
}
