import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { FluidSegmented, Slider } from '../../../shared/ui';
import { pointerGlowLeave, pointerGlowMove } from '../../../shared/hooks/usePointerGlow';
import {
  BRAND_LOGOS,
  logoPreviewUrl,
  matchBrandLogo,
  type BrandLogo,
} from '../templates/brandLogos';
import { TemplatePicker } from './TemplatePicker';
import type { LogoMode, SocialAspect, ToolSettings } from '../types';
import type { TemplateId } from '../templates';

export interface StylePanelProps {
  settings: ToolSettings;
  brand: string;
  onSettingsChange: (patch: Partial<ToolSettings>) => void;
  onTemplateChange: (template: TemplateId) => void;
}

const LOGO_MODES: readonly { value: LogoMode; label: string }[] = [
  { value: 'brand', label: '官方原色' },
  { value: 'mono', label: '单色自适应' },
  { value: 'none', label: '不显示' },
];

const ASPECTS: readonly { value: SocialAspect; label: string }[] = [
  { value: 'original', label: '原比例' },
  { value: '1:1', label: '1:1' },
  { value: '4:5', label: '4:5' },
  { value: '3:4', label: '3:4' },
];

function BrandTile({
  logo,
  active,
  onClick,
}: {
  logo: BrandLogo;
  active: boolean;
  onClick: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const preview = logoPreviewUrl(logo);
  return (
    <button
      type="button"
      title={logo.label}
      aria-label={`品牌 ${logo.label}`}
      aria-pressed={active}
      onClick={onClick}
      onPointerMove={pointerGlowMove}
      onPointerLeave={pointerGlowLeave}
      className={`pointer-glow flex h-10 items-center justify-center rounded-[var(--radius-control)] border p-1.5 transition-natural ${
        active ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-line-strong'
      }`}
    >
      {preview && !failed ? (
        <img
          src={preview}
          alt={logo.label}
          onError={() => setFailed(true)}
          className="max-h-full max-w-full object-contain"
        />
      ) : (
        <span className="truncate text-[11px] font-semibold text-ink-soft">{logo.label}</span>
      )}
    </button>
  );
}

/** 「样式」Tab：模板 + 快捷微调 + 官方矢量品牌格。 */
export function StylePanel({
  settings,
  brand,
  onSettingsChange,
  onTemplateChange,
}: StylePanelProps) {
  const autoLogo = matchBrandLogo(brand, '');
  const activeBrand = settings.logo === 'auto' ? autoLogo?.id ?? '' : settings.logo;

  return (
    <div className="space-y-4">
      <TemplatePicker value={settings.template} onChange={onTemplateChange} />

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-ink">快捷微调</h2>
          <span className="text-[11px] text-ink-faint">原图 1:1 零重采样</span>
        </div>
        <div className="space-y-2.5 rounded-[var(--radius-card)] border border-line bg-surface p-3">
          <Slider
            label="留白 / 边框比例"
            min={0.6}
            max={1.6}
            step={0.05}
            value={settings.frameScale}
            onChange={(frameScale) => onSettingsChange({ frameScale })}
          />
          <Slider
            label="字号缩放"
            min={0.75}
            max={1.35}
            step={0.05}
            value={settings.fontScale}
            onChange={(fontScale) => onSettingsChange({ fontScale })}
          />
          <div>
            <span className="mb-1.5 block text-[12px] font-medium text-ink-soft">品牌标样式</span>
            <FluidSegmented
              layoutId="studio-logo-mode-pill"
              ariaLabel="品牌标样式"
              value={settings.logoMode}
              onChange={(logoMode) => onSettingsChange({ logoMode })}
              options={LOGO_MODES}
              compact
            />
          </div>
          <div>
            <span className="mb-1.5 block text-[12px] font-medium text-ink-soft">社交无损画幅</span>
            <FluidSegmented
              layoutId="studio-aspect-pill"
              ariaLabel="社交无损画幅"
              value={settings.aspectRatio}
              onChange={(aspectRatio) => onSettingsChange({ aspectRatio })}
              options={ASPECTS}
              compact
            />
          </div>
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-[13px] font-semibold text-ink">官方矢量品牌标</h2>
          <span className="text-[11px] text-ink-faint">public/brand-logos</span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          <button
            type="button"
            title="自动匹配"
            aria-label="品牌 自动匹配"
            aria-pressed={settings.logo === 'auto'}
            onClick={() => onSettingsChange({ logo: 'auto' })}
            onPointerMove={pointerGlowMove}
            onPointerLeave={pointerGlowLeave}
            className={`pointer-glow flex h-10 items-center justify-center rounded-[var(--radius-control)] border transition-natural ${
              settings.logo === 'auto'
                ? 'border-accent bg-accent-soft'
                : 'border-line bg-surface hover:border-line-strong'
            }`}
          >
            <Sparkles size={16} strokeWidth={1.8} className="text-ink-soft" />
          </button>
          {BRAND_LOGOS.map((logo) => (
            <BrandTile
              key={logo.id}
              logo={logo}
              active={activeBrand === logo.id}
              onClick={() => onSettingsChange({ logo: logo.id })}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
