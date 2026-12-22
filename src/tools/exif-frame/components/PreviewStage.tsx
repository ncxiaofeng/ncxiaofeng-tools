import { ImageIcon, Maximize2, Scan } from 'lucide-react';
import type { RefObject } from 'react';
import type { FrameLayout } from '../templates';
import type { QueueItem } from '../types';

export type PreviewZoom = 'fit' | 'actual';

export interface PreviewStageProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  item: QueueItem | null;
  layout: FrameLayout | null;
  overLimit: boolean;
  progress: string | null;
  zoomMode?: PreviewZoom;
  onZoomModeChange?: (mode: PreviewZoom) => void;
  showSafetyNotice?: boolean;
}

/** 左侧舞台：中央低干扰暗房预览画布 + 适应窗口 / 实际细节切换。 */
export function PreviewStage({
  canvasRef,
  item,
  layout,
  overLimit,
  progress,
  zoomMode = 'fit',
  onZoomModeChange,
  showSafetyNotice = false,
}: PreviewStageProps) {
  const outputPixels = layout ? `${layout.outW} × ${layout.outH}` : '—';
  const originalPixels = item ? `${item.width} × ${item.height}` : '—';
  const size = item ? `${(item.file.size / 1024 / 1024).toFixed(2)} MB` : '—';

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex h-9 shrink-0 items-center justify-between border-b border-line px-3">
        <h2 className="text-[12px] font-semibold text-ink">实时预览</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label="适应窗口"
            aria-pressed={zoomMode === 'fit'}
            onClick={() => onZoomModeChange?.('fit')}
            className={`inline-flex items-center gap-1 rounded-[var(--radius-control)] px-2 py-1 text-[10px] transition-natural ${
              zoomMode === 'fit' ? 'bg-elevated text-ink' : 'text-ink-faint hover:text-ink'
            }`}
          >
            <Maximize2 size={12} strokeWidth={1.8} />
            适应窗口
          </button>
          <button
            type="button"
            aria-label="实际细节"
            aria-pressed={zoomMode === 'actual'}
            onClick={() => onZoomModeChange?.('actual')}
            className={`inline-flex items-center gap-1 rounded-[var(--radius-control)] px-2 py-1 text-[10px] transition-natural ${
              zoomMode === 'actual' ? 'bg-elevated text-ink' : 'text-ink-faint hover:text-ink'
            }`}
          >
            <Scan size={12} strokeWidth={1.8} />
            实际细节
          </button>
        </div>
      </div>

      <div className="darkroom-canvas relative flex min-h-0 flex-1 items-center justify-center overflow-auto p-4">
        {item ? (
          <canvas
            ref={canvasRef}
            className={`rounded-[var(--radius-control)] shadow-[var(--shadow-panel)] ${
              zoomMode === 'fit' ? 'max-h-full max-w-full object-contain' : 'max-w-none'
            }`}
            aria-label="相框预览画布"
          />
        ) : (
          <div className="pointer-events-none flex flex-col items-center gap-3 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-[var(--radius-card)] border border-line bg-surface/60 shadow-[var(--rim-light)]">
              <ImageIcon size={26} strokeWidth={1.4} className="text-ink-faint" />
            </div>
            <p className="text-[13px] text-ink-soft">把照片拖到这里，开始无损加框</p>
            <p className="font-mono text-[10px] text-ink-faint">
              拖放 · 点选 · Ctrl+V · 原图 1:1 不重采样
            </p>
          </div>
        )}
      </div>

      <div className="glass-strong flex h-8 shrink-0 items-center justify-center gap-4 border-t border-line font-mono text-[10px] tabular-nums text-ink-faint">
        <span>原图 {originalPixels}</span>
        <span className="text-line-strong">·</span>
        <span>输出 {outputPixels}</span>
        <span className="text-line-strong">·</span>
        <span>{item?.exif.colorSpace ?? 'sRGB'}</span>
        <span className="text-line-strong">·</span>
        <span>{progress ?? size}</span>
      </div>

      {showSafetyNotice && overLimit && (
        <div className="flex h-7 shrink-0 items-center gap-2 border-t border-line bg-elevated px-3 text-[10px] text-ink-soft">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
          输出像素较大，可在「导出」Tab 按需开启安全缩放。
        </div>
      )}
    </section>
  );
}
