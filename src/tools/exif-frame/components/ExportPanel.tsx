import { ShieldCheck } from 'lucide-react';
import { Segmented, Slider, Switch } from '../../../shared/ui';
import { BRAND_LOGOS, NO_LOGO } from '../templates/brandLogos';
import type { OutputFormat, ToolSettings } from '../types';

export interface ExportPanelProps {
  settings: ToolSettings;
  onChange: (patch: Partial<ToolSettings>) => void;
  overLimit: boolean;
  outputPixels: string;
  colorSpace: string;
  hasP3: boolean;
}

/** 编码 / 隐私 / 广色域 / 16.7MP 安全防护选项。 */
export function ExportPanel({
  settings,
  onChange,
  overLimit,
  outputPixels,
  colorSpace,
  hasP3,
}: ExportPanelProps) {
  return (
    <section className="surface-card rounded-[var(--radius-card)] p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-ink">导出设置</h2>
        <span className="font-mono text-[10px] text-ink-faint">LOCAL · WASM</span>
      </div>

      <div className="space-y-4">
        <div>
          <span className="mb-2 block text-[12px] text-ink-soft">编码格式</span>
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

        <div className="flex items-center justify-between rounded-[var(--radius-control)] bg-elevated px-3 py-2.5">
          <div>
            <span className="block text-[12px] text-ink-soft">剔除 GPS 定位信息</span>
            <span className="block font-mono text-[10px] text-ink-faint">默认开启 · 仅剥离 GPS 指针</span>
          </div>
          <Switch
            checked={settings.stripGps}
            onChange={(stripGps) => onChange({ stripGps })}
            label="剔除 GPS 定位信息"
          />
        </div>

        <label className="block">
          <span className="mb-2 block text-[12px] text-ink-soft">相机品牌矢量标</span>
          <select
            value={settings.logo}
            aria-label="相机品牌矢量标"
            onChange={(event) => onChange({ logo: event.target.value })}
            className="h-9 w-full rounded-[var(--radius-control)] border border-line bg-surface px-2.5 text-[12px] text-ink focus:border-accent focus:outline-none"
          >
            <option value="auto">自动匹配</option>
            <option value={NO_LOGO}>无 Logo</option>
            {BRAND_LOGOS.map((logo) => (
              <option key={logo.id} value={logo.id}>{logo.label}</option>
            ))}
          </select>
        </label>

        {overLimit && (
          <div className="flex items-center justify-between rounded-[var(--radius-control)] border border-accent px-3 py-2.5">
            <div>
              <span className="block text-[12px] font-medium text-ink">超过 16.7MP 安全阈值</span>
              <span className="block font-mono text-[10px] text-ink-faint">当前 {outputPixels} px</span>
            </div>
            <Switch
              checked={settings.safeScale}
              onChange={(safeScale) => onChange({ safeScale })}
              label="启用安全缩放导出"
            />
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
