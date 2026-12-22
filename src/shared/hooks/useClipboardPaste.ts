import { useEffect, useRef } from 'react';
import { matchesAccept } from './useFileDrop';

export interface UseClipboardPasteOptions {
  onFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
}

/** 输入框 / 文本域 / 可编辑区域聚焦时不接管粘贴，避免干扰正常文本粘贴。 */
export function isTextEntry(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
    return true;
  }
  return target.isContentEditable || target.closest('[contenteditable="true"]') !== null;
}

function extractFiles(clipboard: DataTransfer | null): File[] {
  if (!clipboard) return [];
  const files = Array.from(clipboard.files ?? []);
  for (const item of Array.from(clipboard.items ?? [])) {
    if (item.kind !== 'file') continue;
    const file = item.getAsFile();
    if (file && !files.some((existing) => existing.name === file.name && existing.size === file.size)) {
      files.push(file);
    }
  }
  return files;
}

/** 全局粘贴图片/文件接入；文本输入焦点场景下自动让行。 */
export function useClipboardPaste({
  onFiles,
  accept,
  multiple = true,
  disabled = false,
}: UseClipboardPasteOptions): void {
  const onFilesRef = useRef(onFiles);
  onFilesRef.current = onFiles;

  useEffect(() => {
    if (disabled) return;

    const onPaste = (event: ClipboardEvent) => {
      if (isTextEntry(event.target)) return;
      const files = extractFiles(event.clipboardData).filter((file) => matchesAccept(file, accept));
      if (files.length === 0) return;
      event.preventDefault();
      onFilesRef.current(multiple ? files : [files[0]!]);
    };

    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [accept, multiple, disabled]);
}
