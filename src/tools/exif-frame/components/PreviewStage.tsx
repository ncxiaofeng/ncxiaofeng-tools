import type { RefObject } from 'react';
import { ImageIcon, ShieldAlert } from 'lucide-react';
import type { FrameLayout } from '../templates';
import type { QueueItem } from '../types';

export interface PreviewStageProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  item: QueueItem | null;
  layout: FrameLayout | null;
  overLimit: boolean;
  progress: string | null;
}

/** 右侧实时预览画布 + 原图 / 输出 / 色域信息条。 */
export function PreviewStage({ canvasRef, item, layout, overLimit, progress }: PreviewStageProps) {
  const outputPixels = layout ? `${layout.outW} × ${layout.outH}` : '—';
  const originalPixels = item ? `${item.width} × ${item.height}` : '—';
  const size = item ? `${(item.file.size / 1024 / 1024).toFixed(2)} MB` : '—';

  return (
    <section className="surface-card overflow-hidden rounded-[var(--radius-card)]">
      <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
        <h2 className="text-sm font-semibold text-ink">实时预览</h2>
        <span className="font-mono text-[10px] text-ink-faint">最长边 ≤ 1600px · 60fps</span>
      </div>

      <div className="flex min-h-[420px] items-center justify-center overflow-hidden bg-elevated p-6">
        {item ? (
          <canvas
            ref={canvasRef}
            className="max-h-[62vh] max-w-full rounded-[var(--radius-control)] shadow-[var(--shadow-panel)]"
            aria-label="相框预览画布"
          />
        ) : (
          <div className="flex flex-col items-center gap-3 text-center">
            <ImageIcon size={28} strokeWidth={1.5} className="text-ink-faint" />
            <p className="text-sm text-ink-soft">添加照片后即可在此实时预览</p>
            <p className="font-mono text-[11px] text-ink-faint">
              拖放 · 点选 · Ctrl+V · 原图 1:1 不重采样
            </p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 border-t border-line px-5 py-4 font-mono text-[11px] text-ink-faint sm:grid-cols-4">
        <div>
          <span className="block text-[10px] uppercase tracking-wide">原图分辨率</span>
          <span className="mt-1 block tabular-nums text-ink">{originalPixels}</span>
        </div>
        <div>
          <span className="block text-[10px] uppercase tracking-wide">输出像素</span>
          <span className="mt-1 block tabular-nums text-ink">{outputPixels}</span>
        </div>
        <div>
          <span className="block text-[10px] uppercase tracking-wide">色域</span>
          <span className="mt-1 block text-ink">{item?.exif.colorSpace ?? '—'}</span>
        </div>
        <div>
          <span className="block text-[10px] uppercase tracking-wide">文件大小 / 进度</span>
          <span className="mt-1 block tabular-nums text-ink">{progress ?? size}</span>
        </div>
      </div>

      {overLimit && (
        <div className="flex items-center gap-2 border-t border-accent px-5 py-3 text-[12px] text-ink">
          <ShieldAlert size={15} strokeWidth={1.8} className="shrink-0 text-accent" />
          输出超过 16.7MP 安全防护阈值，建议在左侧启用安全缩放导出，避免白屏或崩溃。
        </div>
      )}
    </section>
  );
}
