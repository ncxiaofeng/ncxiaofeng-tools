import { Plus, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useFileDrop } from '../../../shared/hooks/useFileDrop';
import type { QueueItem } from '../types';

const ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

export interface FilmstripProps {
  items: QueueItem[];
  activeId: string | null;
  loading: boolean;
  onAddFiles: (files: File[]) => void;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  originalPixels: string;
  outputPixels: string;
  colorSpace: string;
  fileSize: string;
}

function Thumbnail({ item }: { item: QueueItem }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !item.preview) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const sw = item.width || 1;
    const sh = item.height || 1;
    const targetRatio = canvas.width / canvas.height;
    const sourceRatio = sw / sh;
    let sx = 0;
    let sy = 0;
    let sWidth = sw;
    let sHeight = sh;
    if (sourceRatio > targetRatio) {
      sWidth = sh * targetRatio;
      sx = (sw - sWidth) / 2;
    } else {
      sHeight = sw / targetRatio;
      sy = (sh - sHeight) / 2;
    }
    ctx.drawImage(item.preview, sx, sy, sWidth, sHeight, 0, 0, canvas.width, canvas.height);
  }, [item.preview, item.width, item.height]);

  return (
    <canvas
      ref={ref}
      width={72}
      height={48}
      aria-hidden="true"
      className="h-12 w-[72px] rounded-[6px] border border-line bg-elevated object-cover"
    />
  );
}

/** 画布底部胶片队列条：真实缩略图 + 添加按钮 + 右侧单行元信息。 */
export function Filmstrip({
  items,
  activeId,
  loading,
  onAddFiles,
  onSelect,
  onRemove,
  originalPixels,
  outputPixels,
  colorSpace,
  fileSize,
}: FilmstripProps) {
  const { handleFiles, openFileDialog, inputRef } = useFileDrop({
    onFiles: onAddFiles,
    accept: ACCEPT,
    multiple: true,
    disabled: loading,
  });

  return (
    <div className="glass-strong flex shrink-0 items-center gap-3 border-t border-line px-3 py-2">
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        multiple
        className="sr-only"
        onChange={(event) => {
          handleFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
      <button
        type="button"
        onClick={openFileDialog}
        disabled={loading}
        title="添加照片"
        aria-label="添加照片"
        className="flex h-12 w-[72px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-[6px] border border-dashed border-line-strong text-ink-faint transition-natural hover:border-accent hover:text-accent disabled:opacity-50"
      >
        <Plus size={16} strokeWidth={1.8} />
        <span className="text-[9px]">添加</span>
      </button>

      <div className="filmstrip-scroll flex min-w-0 flex-1 items-center gap-2 overflow-x-auto">
        {items.length === 0 ? (
          <span className="truncate font-mono text-[10px] text-ink-faint">
            暂无照片 · 拖放或 Ctrl+V 添加
          </span>
        ) : (
          items.map((item, index) => {
            const active = item.id === activeId;
            return (
              <div
                key={item.id}
                className={`group relative shrink-0 rounded-[6px] border transition-natural ${
                  active ? 'border-accent' : 'border-line hover:border-line-strong'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(item.id)}
                  title={item.name}
                  aria-label={`选择 ${item.name}`}
                  aria-current={active ? 'true' : undefined}
                  className="block"
                >
                  {item.error ? (
                    <span className="flex h-12 w-[72px] items-center justify-center bg-elevated font-mono text-[9px] text-ink-faint">
                      读取失败
                    </span>
                  ) : (
                    <Thumbnail item={item} />
                  )}
                </button>
                <span className="absolute bottom-0 left-0 rounded-tr-[4px] bg-canvas/85 px-1 font-mono text-[8px] text-ink-soft">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  aria-label={`删除 ${item.name}`}
                  onClick={() => onRemove(item.id)}
                  className="absolute right-0 top-0 hidden rounded-bl-[4px] bg-canvas/90 p-0.5 text-ink-faint hover:text-accent group-hover:block"
                >
                  <X size={11} strokeWidth={2} />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="hidden shrink-0 items-center gap-2 border-l border-line pl-3 font-mono text-[10px] tabular-nums text-ink-faint md:flex">
        <span title="原图 → 输出像素">{originalPixels} → {outputPixels}</span>
        <span className="text-line-strong">·</span>
        <span>{colorSpace}</span>
        <span className="text-line-strong">·</span>
        <span>{fileSize}</span>
      </div>
    </div>
  );
}
