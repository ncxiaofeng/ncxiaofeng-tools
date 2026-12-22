import { UploadCloud } from 'lucide-react';

/** 全屏拖拽落点提示层，与 FileDropzone 视觉一致。 */
export function DropOverlay({ isDragging }: { isDragging: boolean }) {
  if (!isDragging) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-canvas/85 backdrop-blur-sm">
      <div className="surface-card rounded-[var(--radius-modal)] border-2 border-dashed border-accent px-12 py-10 text-center shadow-[var(--shadow-popover)]">
        <UploadCloud size={32} strokeWidth={1.5} className="mx-auto text-accent" />
        <p className="mt-3 text-base font-medium text-ink">释放即可添加图片</p>
        <p className="mt-1 font-mono text-xs text-ink-faint">文件仅在本地处理，不会上传</p>
      </div>
    </div>
  );
}
