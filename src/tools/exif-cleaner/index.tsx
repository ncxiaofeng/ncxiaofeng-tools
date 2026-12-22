import * as exifr from 'exifr';
import { AlertTriangle, Download, FileArchive, ImagePlus, ShieldCheck, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { DropOverlay } from '../../shared/components/DropOverlay';
import { PanelSection } from '../../shared/components/PanelSection';
import { useClipboardPaste } from '../../shared/hooks/useClipboardPaste';
import { useFileDrop } from '../../shared/hooks/useFileDrop';
import { Button } from '../../shared/ui/Button';
import {
  buildZip,
  downloadBlob,
  formatBytes,
  IMAGE_ACCEPT,
  loadImage,
  replaceExtension,
  revokeImage,
  toBlobBytes,
  type LoadedImage,
} from '../../shared/utils/image';
import { detectImageFormat, stripMetadata, type StripResult } from './engine/stripMetadata';

type ExifTags = Record<string, unknown>;

interface CleanerItem {
  id: number;
  loaded: LoadedImage;
  tags: ExifTags;
  hasGps: boolean;
  result: StripResult;
  error?: string;
}

const CAMERA_KEYS: readonly [string, string][] = [
  ['Make', '厂商'],
  ['Model', '机型'],
  ['LensModel', '镜头'],
  ['FNumber', '光圈'],
  ['ExposureTime', '快门'],
  ['ISO', 'ISO'],
  ['FocalLength', '焦距'],
  ['ExposureBiasValue', '曝光补偿'],
  ['Flash', '闪光灯'],
  ['WhiteBalance', '白平衡'],
];

const INFO_KEYS: readonly [string, string][] = [
  ['DateTimeOriginal', '拍摄时间'],
  ['CreateDate', '创建时间'],
  ['ModifyDate', '修改时间'],
  ['ImageWidth', '图像宽度'],
  ['ImageHeight', '图像高度'],
  ['Orientation', '方向'],
  ['ColorSpace', '色彩空间'],
  ['Software', '软件'],
  ['Artist', '作者'],
  ['Copyright', '版权'],
];

function formatTagValue(value: unknown): string {
  if (value == null) return '—';
  if (value instanceof Date) return value.toLocaleString('zh-CN', { hour12: false });
  if (typeof value === 'number') return Number.isInteger(value) ? String(value) : value.toFixed(4);
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function hasGpsTags(tags: ExifTags): boolean {
  return (
    tags['latitude'] !== undefined ||
    tags['longitude'] !== undefined ||
    tags['GPSLatitude'] !== undefined ||
    tags['GPSLongitude'] !== undefined ||
    tags['gps'] !== undefined
  );
}

function outputName(item: CleanerItem): string {
  const ext = detectImageFormat(item.result.bytes) === 'png' ? 'png' : 'jpg';
  return replaceExtension(item.loaded.file.name, ext).replace(/(\.[^.]+)$/, '-clean$1');
}

export default function ExifCleaner() {
  const [items, setItems] = useState<CleanerItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  const itemsRef = useRef<CleanerItem[]>([]);
  itemsRef.current = items;

  const addFiles = useCallback(async (files: File[]) => {
    const candidates = files.filter((file) => /^image\/(jpeg|png)$/i.test(file.type) || /\.(jpe?g|png)$/i.test(file.name));
    if (candidates.length === 0) return;
    setBusy(true);
    const created: CleanerItem[] = [];
    for (const file of candidates) {
      let loaded: LoadedImage | null = null;
      try {
        loaded = await loadImage(file);
        let tags: ExifTags = {};
        try {
          tags = ((await exifr.parse(file, { tiff: true, exif: true, gps: true, xmp: true, icc: false })) ?? {}) as ExifTags;
        } catch {
          tags = {};
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const result = stripMetadata(bytes);
        created.push({
          id: nextId.current++,
          loaded,
          tags,
          hasGps: hasGpsTags(tags),
          result,
        });
      } catch (error) {
        if (loaded) revokeImage(loaded);
        created.push({
          id: nextId.current++,
          loaded: {
            file,
            url: '',
            width: 0,
            height: 0,
          },
          tags: {},
          hasGps: false,
          result: { bytes: new Uint8Array(), removedTypes: [], removedBytes: 0, valid: false },
          error: error instanceof Error ? error.message : '处理失败',
        });
      }
    }
    setItems((prev) => [...prev, ...created]);
    setSelectedId((prev) => prev ?? created[0]?.id ?? null);
    setBusy(false);
  }, []);

  const { isDragging, handleFiles, openFileDialog, inputRef } = useFileDrop({
    onFiles: addFiles,
    accept: IMAGE_ACCEPT,
    multiple: true,
    disabled: busy,
  });
  useClipboardPaste({ onFiles: addFiles, accept: IMAGE_ACCEPT, multiple: true, disabled: busy });

  useEffect(() => () => itemsRef.current.forEach((item) => revokeImage(item.loaded)), []);

  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null;

  const removeItem = (id: number) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) revokeImage(target.loaded);
      return prev.filter((item) => item.id !== id);
    });
    setSelectedId((prev) => (prev === id ? null : prev));
  };

  const downloadOne = (item: CleanerItem) => {
    if (!item.result.valid) return;
    downloadBlob(new Blob([toBlobBytes(item.result.bytes)], { type: item.loaded.file.type || 'image/jpeg' }), outputName(item));
  };

  const downloadAll = async () => {
    const valid = items.filter((item) => item.result.valid);
    if (valid.length === 0) return;
    setBusy(true);
    try {
      const used = new Set<string>();
      const blobs = valid.map((item) => {
        let name = outputName(item);
        while (used.has(name)) name = name.replace(/(\.[^.]+)$/, `-dup$1`);
        used.add(name);
        return { name, data: new Blob([toBlobBytes(item.result.bytes)], { type: item.loaded.file.type || 'image/jpeg' }) };
      });
      downloadBlob(await buildZip(blobs), 'exif-cleaned.zip');
    } finally {
      setBusy(false);
    }
  };

  const totalRemoved = items.reduce((sum, item) => sum + item.result.removedBytes, 0);
  const gpsCount = items.filter((item) => item.hasGps).length;

  return (
    <ToolLayout
      toolId="exif-cleaner"
      title="EXIF 查看与无损抹除"
      description="解析相机参数与 GPS 隐私，纯二进制零重编码剥离元数据"
      runtime="local"
      category="image"
      icon="Eraser"
      headerActions={
        items.length > 0 ? (
          <Button size="sm" variant="primary" icon={<FileArchive size={15} />} onClick={downloadAll} disabled={busy}>
            批量 ZIP
          </Button>
        ) : undefined
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,image/jpeg,image/png"
        multiple
        className="sr-only"
        onChange={(event) => {
          handleFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
      <DropOverlay isDragging={isDragging} />

      <div className="flex flex-col gap-5">
        <PanelSection title="添加图片" hint="JPEG / PNG · 支持 Ctrl+V">
          <Button
            icon={<ImagePlus size={15} />}
            onClick={openFileDialog}
            disabled={busy}
            className="w-full"
          >
            选择图片或拖放到窗口
          </Button>
          <p className="text-[12px] leading-relaxed text-ink-soft">
            抹除引擎直接操作二进制段，不解码、不重编码，像素数据与熵编码流 100% 逐字节保留。
          </p>
        </PanelSection>

        <PanelSection title="隐私总览" hint={`${items.length} 张`}>
          <div className="flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 text-[12px] text-ink-soft">
            <ShieldCheck size={15} className="text-accent" />
            <span>已抹除 {formatBytes(totalRemoved)} 元数据</span>
          </div>
          {gpsCount > 0 && (
            <div className="flex items-start gap-2 rounded-[var(--radius-control)] border border-accent/40 bg-accent-soft px-3 py-2 text-[12px] text-ink">
              <AlertTriangle size={15} className="mt-0.5 shrink-0 text-accent" />
              <span>检测到 {gpsCount} 张图片含 GPS 定位，导出前请务必确认已抹除。</span>
            </div>
          )}
        </PanelSection>

        {selected && (
          <PanelSection title="元数据详情" hint={selected.loaded.file.name}>
            {selected.hasGps && (
              <div className="rounded-[var(--radius-control)] border border-accent/40 bg-accent-soft p-3">
                <div className="flex items-center gap-1.5 text-[12px] font-semibold text-accent">
                  <AlertTriangle size={14} />
                  GPS 位置隐私警告
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-1 font-mono text-[11px] tabular-nums text-ink">
                  <dt>纬度</dt>
                  <dd>{formatTagValue(selected.tags['latitude'] ?? selected.tags['GPSLatitude'])}</dd>
                  <dt>经度</dt>
                  <dd>{formatTagValue(selected.tags['longitude'] ?? selected.tags['GPSLongitude'])}</dd>
                </dl>
              </div>
            )}
            <div>
              <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-faint">相机参数</p>
              <dl className="grid grid-cols-[70px_minmax(0,1fr)] gap-y-1 text-[12px]">
                {CAMERA_KEYS.map(([key, label]) => (
                  <div key={key} className="contents">
                    <dt className="text-ink-faint">{label}</dt>
                    <dd className="truncate font-mono tabular-nums text-ink">{formatTagValue(selected.tags[key])}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="border-t border-line pt-3">
              <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-faint">时间与尺寸</p>
              <dl className="grid grid-cols-[70px_minmax(0,1fr)] gap-y-1 text-[12px]">
                {INFO_KEYS.map(([key, label]) => (
                  <div key={key} className="contents">
                    <dt className="text-ink-faint">{label}</dt>
                    <dd className="truncate font-mono tabular-nums text-ink">{formatTagValue(selected.tags[key])}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div className="border-t border-line pt-3 font-mono text-[11px] text-ink-soft">
              移除段：{selected.result.removedTypes.length > 0 ? selected.result.removedTypes.join(' · ') : '无元数据'}
            </div>
          </PanelSection>
        )}
      </div>

      <div className="flex flex-col gap-5">
        {items.length === 0 ? (
          <div className="surface-card flex min-h-80 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong p-8 text-center">
            <ShieldCheck size={30} strokeWidth={1.5} className="text-ink-faint" />
            <p className="mt-4 text-[13px] font-medium text-ink">拖入 JPEG / PNG 开始检查隐私信息</p>
            <p className="mt-1 font-mono text-[11px] text-ink-faint">支持 Ctrl / ⌘ + V 粘贴 · 全程离线</p>
          </div>
        ) : (
          <div className="surface-card rounded-[var(--radius-card)] p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[13px] font-semibold text-ink">清洗队列</h2>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">{items.length} 张</span>
            </div>
            <div className="flex flex-col gap-2">
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`flex items-center gap-3 rounded-[var(--radius-control)] border p-2 transition-natural ${
                    selected?.id === item.id ? 'border-accent/50 bg-accent-soft' : 'border-line bg-elevated'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    {item.loaded.url ? (
                      <img
                        src={item.loaded.url}
                        alt=""
                        className="h-12 w-12 shrink-0 rounded-[6px] object-cover"
                      />
                    ) : (
                      <span className="h-12 w-12 shrink-0 rounded-[6px] bg-surface" />
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-medium text-ink">{item.loaded.file.name}</span>
                      <span className="mt-0.5 block font-mono text-[11px] tabular-nums text-ink-faint">
                        {item.error ?? (
                          <>
                            {formatBytes(item.loaded.file.size)} → {formatBytes(item.result.bytes.length)} · 移除{' '}
                            {item.result.removedTypes.length} 段
                          </>
                        )}
                      </span>
                      {item.hasGps && (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] text-accent">
                          <AlertTriangle size={11} /> 含 GPS
                        </span>
                      )}
                    </span>
                  </button>
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Download size={14} />}
                    onClick={() => downloadOne(item)}
                    disabled={!item.result.valid}
                    aria-label={`下载 ${item.loaded.file.name}`}
                  />
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 size={14} />}
                    onClick={() => removeItem(item.id)}
                    aria-label={`删除 ${item.loaded.file.name}`}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ToolLayout>
  );
}
