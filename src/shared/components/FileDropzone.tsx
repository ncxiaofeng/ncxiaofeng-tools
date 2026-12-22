import { UploadCloud } from 'lucide-react';
import type { ReactNode } from 'react';
import { useFileDrop } from '../hooks/useFileDrop';

export interface FileDropzoneProps {
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  title?: string;
  hint?: string;
  children?: ReactNode;
}

/** 统一的拖放/点选接入区；拖拽文件进入窗口时叠加全屏落点提示。 */
export function FileDropzone({
  onFiles,
  accept,
  multiple = false,
  disabled = false,
  title = '拖放文件到这里，或点击选择',
  hint = '也可以直接 Ctrl / ⌘ + V 粘贴',
  children,
}: FileDropzoneProps) {
  const { isDragging, handleFiles, openFileDialog, inputRef } = useFileDrop({
    onFiles,
    accept,
    multiple,
    disabled,
  });

  return (
    <>
      <div
        className={`surface-card flex min-h-64 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed p-8 text-center transition-natural ${
          isDragging ? 'border-accent bg-accent-soft' : 'border-line-strong'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="sr-only"
          onChange={(event) => {
            handleFiles(Array.from(event.target.files ?? []));
            event.target.value = '';
          }}
        />
        <button
          type="button"
          onClick={openFileDialog}
          disabled={disabled}
          className="group flex flex-col items-center gap-3 disabled:opacity-50"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-[var(--radius-card)] bg-elevated text-ink-soft transition-natural group-hover:text-accent">
            <UploadCloud size={22} strokeWidth={1.6} />
          </span>
          <span className="text-sm font-medium text-ink">{title}</span>
          <span className="font-mono text-[11px] text-ink-faint">{hint}</span>
        </button>
        {children}
      </div>

      {isDragging && (
        <div className="pointer-events-none fixed inset-0 z-[60] flex items-center justify-center bg-canvas/85 backdrop-blur-sm">
          <div className="surface-card rounded-[var(--radius-modal)] border-2 border-dashed border-accent px-12 py-10 text-center shadow-[var(--shadow-popover)]">
            <UploadCloud size={32} strokeWidth={1.5} className="mx-auto text-accent" />
            <p className="mt-3 text-base font-medium text-ink">释放即可添加文件</p>
            <p className="mt-1 font-mono text-xs text-ink-faint">文件仅在本地处理，不会上传</p>
          </div>
        </div>
      )}
    </>
  );
}
