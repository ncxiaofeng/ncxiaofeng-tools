import { Images, Trash2, UploadCloud, X } from 'lucide-react';
import { useFileDrop } from '../../../shared/hooks/useFileDrop';
import { Button } from '../../../shared/ui';
import type { QueueItem } from '../types';

export interface QueuePanelProps {
  items: QueueItem[];
  activeId: string | null;
  loading: boolean;
  onAddFiles: (files: File[]) => void;
  onSelect: (id: string) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

const ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

/** 多图队列：复用全局 useFileDrop，支持切换预览 / 删除 / 清空。 */
export function QueuePanel({
  items,
  activeId,
  loading,
  onAddFiles,
  onSelect,
  onRemove,
  onClear,
}: QueuePanelProps) {
  const { isDragging, handleFiles, openFileDialog, inputRef } = useFileDrop({
    onFiles: onAddFiles,
    accept: ACCEPT,
    multiple: true,
    disabled: loading,
  });

  return (
    <section className="surface-card rounded-[var(--radius-card)] p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Images size={16} strokeWidth={1.8} />
          图片队列
          <span className="font-mono text-[11px] text-ink-faint">({items.length})</span>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="text-[12px] text-ink-faint transition-natural hover:text-accent"
          >
            清空
          </button>
        )}
      </div>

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
        className={`flex w-full flex-col items-center gap-2 rounded-[var(--radius-control)] border border-dashed px-4 py-6 text-center transition-natural disabled:opacity-50 ${
          isDragging ? 'border-accent bg-accent-soft' : 'border-line-strong hover:border-accent'
        }`}
      >
        <UploadCloud size={20} strokeWidth={1.6} className="text-ink-soft" />
        <span className="text-[13px] text-ink">{loading ? '正在读取图片…' : '拖放或点选照片'}</span>
        <span className="font-mono text-[10px] text-ink-faint">JPEG / PNG / WebP · 支持 Ctrl+V</span>
      </button>

      {items.length > 0 && (
        <ul className="mt-4 space-y-2">
          {items.map((item, index) => {
            const active = item.id === activeId;
            return (
              <li key={item.id}>
                <div
                  className={`group flex items-center gap-2 rounded-[var(--radius-control)] border px-2.5 py-2 transition-natural ${
                    active ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(item.id)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    aria-current={active ? 'true' : undefined}
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] bg-elevated font-mono text-[10px] text-ink-soft">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[12px] text-ink">{item.name}</span>
                      <span className="block font-mono text-[10px] text-ink-faint">
                        {item.width}×{item.height}
                        {item.error ? ' · 读取失败' : ''}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`删除 ${item.name}`}
                    onClick={() => onRemove(item.id)}
                    className="rounded-[6px] p-1 text-ink-faint transition-natural hover:bg-elevated hover:text-accent"
                  >
                    <X size={14} strokeWidth={1.8} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-canvas/85 backdrop-blur-sm">
          <div className="surface-card rounded-[var(--radius-modal)] border-2 border-dashed border-accent px-10 py-8 text-center">
            <UploadCloud size={28} strokeWidth={1.5} className="mx-auto text-accent" />
            <p className="mt-2 text-sm font-medium text-ink">释放即可加入队列</p>
          </div>
        </div>
      )}

      {items.length > 1 && (
        <Button
          variant="ghost"
          size="sm"
          icon={<Trash2 size={14} strokeWidth={1.8} />}
          onClick={onClear}
          className="mt-3 w-full"
        >
          清空全部
        </Button>
      )}
    </section>
  );
}
