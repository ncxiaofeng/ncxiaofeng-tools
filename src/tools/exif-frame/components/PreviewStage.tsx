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

const ZOOM_BUTTON =
  'inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium transition-natural';

/** 左侧舞台：无多余标题横条，右上角液态玻璃缩放胶囊 + 暗房预览画布。 */
export function PreviewStage({
  canvasRef,
  item,
  overLimit,
  zoomMode = 'fit',
  onZoomModeChange,
  showSafetyNotice = false,
}: PreviewStageProps) {
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <h2 className="sr-only">实时预览</h2>

      <div className="darkroom-canvas relative flex min-h-0 flex-1 items-center justify-center overflow-auto p-4">
        <div
          role="group"
          aria-label="预览缩放"
          className="glass absolute right-3 top-3 z-10 flex items-center gap-0.5 rounded-full border border-white/[0.12] bg-black/50 p-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] backdrop-blur-md"
        >
          <button
            type="button"
            aria-label="适应窗口"
            aria-pressed={zoomMode === 'fit'}
            onClick={() => onZoomModeChange?.('fit')}
            className={`${ZOOM_BUTTON} ${
              zoomMode === 'fit'
                ? 'bg-white/[0.14] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                : 'text-white/65 hover:text-white'
            }`}
          >
            <Maximize2 size={13} strokeWidth={1.8} />
            适应窗口
          </button>
          <button
            type="button"
            aria-label="实际细节"
            aria-pressed={zoomMode === 'actual'}
            onClick={() => onZoomModeChange?.('actual')}
            className={`${ZOOM_BUTTON} ${
              zoomMode === 'actual'
                ? 'bg-white/[0.14] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                : 'text-white/65 hover:text-white'
            }`}
          >
            <Scan size={13} strokeWidth={1.8} />
            实际细节
          </button>
        </div>

        {item ? (
          <canvas
            ref={canvasRef}
            className={`rounded-[var(--radius-control)] border border-white/[0.12] shadow-[0_20px_60px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.08)] ${
              zoomMode === 'fit' ? 'max-h-full max-w-full object-contain' : 'max-w-none'
            }`}
            aria-label="相框预览画布"
          />
        ) : (
          <div className="pointer-events-none flex flex-col items-center gap-3 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-[var(--radius-card)] border border-white/[0.12] bg-white/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]">
              <ImageIcon size={26} strokeWidth={1.4} className="text-white/60" />
            </div>
            <p className="text-[14px] text-white/85">把照片拖到这里，开始无损加框</p>
            <p className="font-mono text-[11px] text-white/50">
              拖放 · 点选 · Ctrl+V · 原图 1:1 不重采样
            </p>
          </div>
        )}
      </div>

      {showSafetyNotice && overLimit && (
        <div className="flex h-8 shrink-0 items-center gap-2 border-t border-line bg-elevated px-3 text-[11px] text-ink-soft">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
          输出像素较大，可在「导出」Tab 按需开启安全缩放。
        </div>
      )}
    </section>
  );
}
