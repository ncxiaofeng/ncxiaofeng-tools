import { ShieldCheck } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import type { ReactNode } from 'react';
import { FluidSegmented } from '../../../shared/ui';
import type { ExifSnapshot } from '../engine/exifParser';
import type { TemplateId } from '../templates';
import type { FieldKey, ToolSettings } from '../types';
import { ExportPanel } from './ExportPanel';
import { FieldControls } from './FieldControls';
import { StylePanel } from './StylePanel';

type StudioTab = 'style' | 'info' | 'export';

const TABS: readonly { value: StudioTab; label: string }[] = [
  { value: 'style', label: '样式' },
  { value: 'info', label: '信息' },
  { value: 'export', label: '导出' },
];

export interface StudioPanelProps {
  activeTab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  settings: ToolSettings;
  exif: ExifSnapshot;
  overLimit: boolean;
  showSafetyNotice: boolean;
  outputPixels: string;
  onSettingsChange: (patch: Partial<ToolSettings>) => void;
  onTemplateChange: (template: TemplateId) => void;
  onFieldChange: (key: FieldKey, patch: Partial<ToolSettings['overrides'][FieldKey]>) => void;
  onUse35mmChange: (value: boolean) => void;
}

/** 右侧固定独立滚动属性面板：3 段流体胶囊 Tab + 柔和阻尼内容过渡。 */
export function StudioPanel({
  activeTab,
  onTabChange,
  settings,
  exif,
  overLimit,
  showSafetyNotice,
  outputPixels,
  onSettingsChange,
  onTemplateChange,
  onFieldChange,
  onUse35mmChange,
}: StudioPanelProps) {
  const reduced = useReducedMotion();
  const transition = reduced
    ? { duration: 0 }
    : { type: 'spring' as const, stiffness: 420, damping: 32 };

  const panel = (id: StudioTab, content: ReactNode) => (
    <motion.div
      initial={false}
      animate={{ opacity: activeTab === id ? 1 : 0, y: activeTab === id ? 0 : 6 }}
      transition={transition}
      style={{ display: activeTab === id ? 'block' : 'none' }}
    >
      {content}
    </motion.div>
  );

  return (
    <aside className="flex min-h-0 min-w-0 flex-col border-t border-line bg-canvas lg:border-l lg:border-t-0">
      <div className="glass-strong shrink-0 px-3 py-2.5">
        <FluidSegmented
          layoutId="studio-main-tab-pill"
          ariaLabel="属性面板"
          value={activeTab}
          onChange={onTabChange}
          options={TABS}
        />
      </div>

      <div className="filmstrip-scroll min-h-0 flex-1 overflow-y-auto p-3">
        {panel(
          'style',
          <StylePanel
            settings={settings}
            brand={exif.make}
            onSettingsChange={onSettingsChange}
            onTemplateChange={onTemplateChange}
          />,
        )}

        {panel(
          'info',
          <div className="space-y-4">
            <FieldControls
              exif={exif}
              overrides={settings.overrides}
              use35mm={settings.use35mm}
              onChange={onFieldChange}
              onUse35mmChange={onUse35mmChange}
            />
            {exif.hasGps && (
              <div className="mt-3 flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 text-[11px] text-ink-soft">
                <ShieldCheck size={14} strokeWidth={1.8} className="shrink-0 text-accent" />
                检测到 GPS 定位 · 导出默认剔除
              </div>
            )}
          </div>,
        )}

        {panel(
          'export',
          <ExportPanel
            settings={settings}
            onChange={onSettingsChange}
            overLimit={overLimit}
            outputPixels={outputPixels}
            colorSpace={exif.colorSpace}
            hasP3={exif.hasP3Profile}
            showSafetyNotice={showSafetyNotice}
          />,
        )}
      </div>
    </aside>
  );
}

export type { StudioTab };
