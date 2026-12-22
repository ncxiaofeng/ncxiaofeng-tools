import { Download, FileArchive, ImageDown, ImagePlus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { injectJpegMetadata, injectPngMetadata } from '../exif-frame/engine/metadataInjector';
import { ImageCompare } from '../../shared/components/ImageCompare';
import { DropOverlay } from '../../shared/components/DropOverlay';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { useClipboardPaste } from '../../shared/hooks/useClipboardPaste';
import { useFileDrop } from '../../shared/hooks/useFileDrop';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import { Switch } from '../../shared/ui/Switch';
import {
  buildZip,
  canvasToBlob,
  createCanvas,
  downloadBlob,
  formatBytes,
  IMAGE_ACCEPT,
  loadImage,
  replaceExtension,
  revokeImage,
  toBlobBytes,
  type LoadedImage,
} from '../../shared/utils/image';
import { buildCompressJpegOptions, computeScaledSize, savingsPercent } from './engine/compress';

type OutputFormat = 'jpeg' | 'webp' | 'png';

interface CompressItem {
  id: number;
  loaded: LoadedImage;
  compressed: Uint8Array | null;
  compressedUrl: string | null;
  error?: string;
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片解码失败'));
    img.src = url;
  });
}

export default function ImageCompress() {
  const [items, setItems] = useState<CompressItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [format, setFormat] = useState<OutputFormat>('jpeg');
  const [quality, setQuality] = useState(82);
  const [maxWidth, setMaxWidth] = useState(0);
  const [maxHeight, setMaxHeight] = useState(0);
  const [preserveMetadata, setPreserveMetadata] = useState(false);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  const itemsRef = useRef<CompressItem[]>([]);
  itemsRef.current = items;

  const addFiles = useCallback(async (files: File[]) => {
    const candidates = files.filter((file) => file.type.startsWith('image/'));
    if (candidates.length === 0) return;
    const created: CompressItem[] = [];
    for (const file of candidates) {
      try {
        created.push({ id: nextId.current++, loaded: await loadImage(file), compressed: null, compressedUrl: null });
      } catch {
        // 跳过无法解码的文件
      }
    }
    setItems((prev) => [...prev, ...created]);
    setSelectedId((prev) => prev ?? created[0]?.id ?? null);
  }, []);

  const { isDragging, handleFiles, openFileDialog, inputRef } = useFileDrop({
    onFiles: addFiles,
    accept: IMAGE_ACCEPT,
    multiple: true,
  });
  useClipboardPaste({ onFiles: addFiles, accept: IMAGE_ACCEPT, multiple: true });

  useEffect(() => () => itemsRef.current.forEach((item) => {
    revokeImage(item.loaded);
    if (item.compressedUrl) URL.revokeObjectURL(item.compressedUrl);
  }), []);

  const itemsKey = items.map((item) => `${item.id}:${item.loaded.file.name}:${item.loaded.file.size}`).join('|');

  // 参数或队列变化时串行重新压缩，避免并发内存峰值
  useEffect(() => {
    const queue = itemsRef.current;
    if (queue.length === 0) return;
    let cancelled = false;
    setBusy(true);

    const compressOne = async (loaded: LoadedImage): Promise<Uint8Array> => {
      const target = computeScaledSize(loaded.width, loaded.height, maxWidth, maxHeight);
      const canvas = createCanvas(target.width, target.height);
      const context = canvas.getContext('2d', { willReadFrequently: format === 'jpeg' });
      if (!context) throw new Error('Canvas 不可用');
      const img = await loadImageFromUrl(loaded.url);
      context.drawImage(img, 0, 0, target.width, target.height);
      const sourceBytes = new Uint8Array(await loaded.file.arrayBuffer());

      if (format === 'jpeg') {
        const { encode } = await import('@jsquash/jpeg');
        const imageData = context.getImageData(0, 0, target.width, target.height);
        let output: Uint8Array = new Uint8Array(await encode(imageData, buildCompressJpegOptions(quality)));
        if (preserveMetadata) output = injectJpegMetadata(output, sourceBytes);
        return output;
      }

      const mime = format === 'webp' ? 'image/webp' : 'image/png';
      const blob = await canvasToBlob(canvas, mime, format === 'png' ? undefined : quality / 100);
      let bytes: Uint8Array = new Uint8Array(await blob.arrayBuffer());
      if (preserveMetadata && format === 'png') bytes = injectPngMetadata(bytes, sourceBytes);
      return bytes;
    };

    (async () => {
      const outputs = new Map<number, { bytes: Uint8Array; url: string; error?: string }>();
      for (const item of queue) {
        if (cancelled) break;
        try {
          const bytes = await compressOne(item.loaded);
          if (cancelled) break;
          outputs.set(item.id, { bytes, url: URL.createObjectURL(new Blob([toBlobBytes(bytes)])) });
        } catch (cause) {
          outputs.set(item.id, {
            bytes: new Uint8Array(),
            url: '',
            error: cause instanceof Error ? cause.message : '压缩失败',
          });
        }
      }
      if (cancelled) {
        for (const output of outputs.values()) if (output.url) URL.revokeObjectURL(output.url);
        return;
      }
      setItems((prev) =>
        prev.map((item) => {
          const output = outputs.get(item.id);
          if (!output) return { ...item, compressed: null, compressedUrl: null };
          if (item.compressedUrl) URL.revokeObjectURL(item.compressedUrl);
          return { ...item, compressed: output.bytes, compressedUrl: output.url || null, error: output.error };
        }),
      );
      setBusy(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [itemsKey, format, quality, maxWidth, maxHeight, preserveMetadata]);

  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null;
  const totalOriginal = items.reduce((sum, item) => sum + item.loaded.file.size, 0);
  const totalCompressed = items.reduce((sum, item) => sum + (item.compressed?.length ?? item.loaded.file.size), 0);

  const removeItem = (id: number) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        revokeImage(target.loaded);
        if (target.compressedUrl) URL.revokeObjectURL(target.compressedUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const outputFilename = (item: CompressItem) => replaceExtension(item.loaded.file.name, format);

  const downloadOne = (item: CompressItem) => {
    if (!item.compressed) return;
    downloadBlob(new Blob([toBlobBytes(item.compressed)]), outputFilename(item));
  };

  const downloadAll = async () => {
    const valid = items.filter((item) => item.compressed);
    if (valid.length === 0) return;
    setBusy(true);
    try {
      const used = new Set<string>();
      const blobs = valid.map((item) => {
        let name = outputFilename(item);
        while (used.has(name)) name = name.replace(/(\.[^.]+)$/, `-dup$1`);
        used.add(name);
        return { name, data: new Blob([toBlobBytes(item.compressed!)]) };
      });
      downloadBlob(await buildZip(blobs), 'compressed-images.zip');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolLayout
      toolId="image-compress"
      title="高保真图片压缩与格式转换"
      description="MozJPEG WASM 与原生 WebP/PNG 编码，实时左右对比与批量 ZIP 导出"
      runtime="wasm"
      category="image"
      icon="ImageDown"
      headerActions={
        items.length > 0 ? (
          <>
            <Button
              size="sm"
              icon={<Download size={14} />}
              onClick={() => selected && downloadOne(selected)}
              disabled={!selected?.compressed || busy}
            >
              下载当前
            </Button>
            <Button size="sm" variant="primary" icon={<FileArchive size={14} />} onClick={downloadAll} disabled={busy}>
              批量 ZIP
            </Button>
          </>
        ) : undefined
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        multiple
        className="sr-only"
        onChange={(event) => {
          handleFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
      <DropOverlay isDragging={isDragging} />

      <div className="flex flex-col gap-5">
        <PanelSection title="添加图片" hint={`${items.length} 张`}>
          <Button icon={<ImagePlus size={15} />} onClick={openFileDialog}>
            选择图片 / 拖放 / Ctrl+V
          </Button>
          <p className="text-[12px] leading-relaxed text-ink-faint">
            JPEG 使用 MozJPEG WASM 本地编码；全部处理均在浏览器完成，不上传服务器。
          </p>
        </PanelSection>

        <PanelSection title="输出格式">
          <FluidSegmented
            layoutId="compress-format"
            ariaLabel="输出格式"
            options={[
              { value: 'jpeg', label: 'JPEG' },
              { value: 'webp', label: 'WebP' },
              { value: 'png', label: 'PNG 无损' },
            ]}
            value={format}
            onChange={setFormat}
          />
          {format !== 'png' && (
            <Slider label="画质" min={10} max={100} value={quality} onChange={setQuality} />
          )}
        </PanelSection>

        <PanelSection title="最大尺寸" hint="等比缩放 · 0 为不限">
          <label className="flex items-center justify-between gap-3 text-[12px] text-ink-soft">
            最大宽度 (px)
            <input
              type="number"
              min={0}
              max={16384}
              value={maxWidth}
              onChange={(event) => setMaxWidth(Math.max(0, Number(event.target.value) || 0))}
              className="h-8 w-24 rounded-[var(--radius-control)] border border-line bg-elevated px-2 text-right font-mono tabular-nums text-ink"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-[12px] text-ink-soft">
            最大高度 (px)
            <input
              type="number"
              min={0}
              max={16384}
              value={maxHeight}
              onChange={(event) => setMaxHeight(Math.max(0, Number(event.target.value) || 0))}
              className="h-8 w-24 rounded-[var(--radius-control)] border border-line bg-elevated px-2 text-right font-mono tabular-nums text-ink"
            />
          </label>
        </PanelSection>

        <PanelSection title="元数据">
          <div className="flex items-center justify-between text-[12px] text-ink-soft">
            <span>保留 EXIF / ICC</span>
            <Switch checked={preserveMetadata} onChange={setPreserveMetadata} ariaLabel="保留 EXIF / ICC" />
          </div>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            JPEG / PNG 可无损回写元数据；WebP 暂不支持元数据回写。
          </p>
        </PanelSection>

        {items.length > 0 && (
          <PanelSection title="汇总" hint={busy ? '处理中…' : '已完成'}>
            <div className="flex items-baseline justify-between font-mono text-[12px] tabular-nums">
              <span className="text-ink-faint">{formatBytes(totalOriginal)}</span>
              <span className="text-ink">→ {formatBytes(totalCompressed)}</span>
              <span className="font-semibold text-accent">{savingsPercent(totalOriginal, totalCompressed).toFixed(1)}%</span>
            </div>
          </PanelSection>
        )}
      </div>

      <div className="flex flex-col gap-5">
        {!selected ? (
          <div className="surface-card flex min-h-80 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong p-8 text-center">
            <ImageDown size={30} strokeWidth={1.5} className="text-ink-faint" />
            <p className="mt-4 text-[13px] font-medium text-ink">拖入图片，实时对比压缩效果</p>
            <p className="mt-1 font-mono text-[11px] text-ink-faint">支持多张 · Ctrl / ⌘ + V 粘贴 · 全程离线</p>
          </div>
        ) : (
          <>
            {selected.compressedUrl ? (
              <ImageCompare
                beforeSrc={selected.loaded.url}
                afterSrc={selected.compressedUrl}
                beforeLabel="原图"
                afterLabel={`压缩后 ${format.toUpperCase()}`}
              />
            ) : (
              <div className="darkroom-canvas flex min-h-72 items-center justify-center rounded-[var(--radius-card)] border border-line p-6 text-[12px] text-ink-faint">
                {selected.error ?? '正在本地编码…'}
              </div>
            )}
            <div className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">压缩队列</h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  {formatBytes(selected.loaded.file.size)} → {formatBytes(selected.compressed?.length ?? 0)} ·{' '}
                  {savingsPercent(selected.loaded.file.size, selected.compressed?.length ?? selected.loaded.file.size).toFixed(1)}% 体积
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {items.map((item) => {
                  const saved = savingsPercent(item.loaded.file.size, item.compressed?.length ?? item.loaded.file.size);
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center gap-3 rounded-[var(--radius-control)] border p-2 transition-natural ${
                        selected.id === item.id ? 'border-accent/50 bg-accent-soft' : 'border-line bg-elevated'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedId(item.id)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      >
                        <img src={item.loaded.url} alt="" className="h-11 w-11 shrink-0 rounded-[6px] object-cover" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] font-medium text-ink">{item.loaded.file.name}</span>
                          <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                            {formatBytes(item.loaded.file.size)} → {formatBytes(item.compressed?.length ?? 0)} · {saved.toFixed(1)}%
                          </span>
                        </span>
                      </button>
                      <Button size="sm" variant="ghost" icon={<Download size={14} />} onClick={() => downloadOne(item)} disabled={!item.compressed} aria-label={`下载 ${item.loaded.file.name}`} />
                      <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => removeItem(item.id)} aria-label={`删除 ${item.loaded.file.name}`} />
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </ToolLayout>
  );
}
