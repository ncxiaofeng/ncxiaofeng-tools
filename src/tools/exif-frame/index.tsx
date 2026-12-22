import { Download, LoaderCircle, Package, Square } from 'lucide-react';
import JSZip from 'jszip';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FieldControls,
  ExportPanel,
  PreviewStage,
  QueuePanel,
  TemplatePicker,
} from './components';
import {
  composeCameraTitle,
  parseExif,
  type ExifSnapshot,
} from './engine/exifParser';
import { encodeJpeg } from './engine/jpegEncoder';
import { injectJpegMetadata, injectPngMetadata } from './engine/metadataInjector';
import {
  buildSafeExportPlan,
  canvasToPngBytes,
  canvasToRaster,
  createFrameCanvas,
  createPreviewSource,
  decodeImage,
  loadLogoImage,
  renderFrame,
} from './engine/renderer';
import { composeDisplayFields } from './fieldComposition';
import { computeFrameLayout, previewSize, SAFE_PIXEL_LIMIT } from './templates';
import { NO_LOGO } from './templates/brandLogos';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { useClipboardPaste } from '../../shared/hooks/useClipboardPaste';
import { Badge, Button } from '../../shared/ui';
import {
  defaultSettings,
  type FieldKey,
  type OutputFormat,
  type QueueItem,
  type ToolSettings,
} from './types';

const ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

function logoColorFor(template: ToolSettings['template']): string {
  return template === 'dark-gallery' || template === 'glass-float' ? '#f3f4f6' : '#111318';
}

function safeFileName(name: string, extension: string): string {
  const base = name.replace(/\.[^.]+$/, '').replace(/[^\w\u4e00-\u9fa5-]+/g, '-').replace(/^-+|-+$/g, '');
  return `${base || 'photo'}-framed.${extension}`;
}

function download(bytes: Uint8Array, name: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface EncodedResult {
  bytes: Uint8Array;
  extension: string;
  mime: string;
}

/** 单张完整导出管线：解码 → 布局 → 1:1 贴图 → WASM/PNG 编码 → 二进制元数据回写。 */
async function encodeItem(item: QueueItem, settings: ToolSettings): Promise<EncodedResult> {
  const decoded = await decodeImage(item.file);
  try {
    const plan = settings.safeScale
      ? buildSafeExportPlan(settings.template, decoded.width, decoded.height)
      : {
          layout: computeFrameLayout(settings.template, decoded.width, decoded.height),
          sourceWidth: decoded.width,
          sourceHeight: decoded.height,
        };

    let source = decoded.source;
    if (plan.sourceWidth !== decoded.width || plan.sourceHeight !== decoded.height) {
      const scaled = createFrameCanvas(plan.sourceWidth, plan.sourceHeight);
      scaled.ctx.drawImage(decoded.source, 0, 0, plan.sourceWidth, plan.sourceHeight);
      source = scaled.canvas;
    }

    const color = logoColorFor(settings.template);
    const logo = await loadLogoImage(item.exif.make, color, settings.logo);
    const frame = renderFrame({
      source,
      layout: plan.layout,
      fields: composeDisplayFields(item.exif, settings.overrides, settings.use35mm),
      logo,
      showLogo: settings.logo !== NO_LOGO,
      logoColor: color,
      useP3: item.exif.hasP3Profile,
    });

    const format: OutputFormat = settings.format;
    let bytes: Uint8Array;
    if (format === 'png') {
      const raw = await canvasToPngBytes(frame.canvas);
      bytes = injectPngMetadata(raw, item.bytes, { stripGps: settings.stripGps });
      return { bytes, extension: 'png', mime: 'image/png' };
    }
    const raw = await encodeJpeg(canvasToRaster(frame), settings.quality);
    bytes = injectJpegMetadata(raw, item.bytes, { stripGps: settings.stripGps });
    return { bytes, extension: 'jpg', mime: 'image/jpeg' };
  } finally {
    decoded.close();
  }
}

/**
 * WP-2 旗舰工作台：5 套模板、逐项 EXIF 覆写、双通道渲染、无损元数据回写与串行 ZIP 导出。
 */
export default function ExifFrameTool() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [settings, setSettings] = useState<ToolSettings>(defaultSettings);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const cancelRef = useRef(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const activeItem = useMemo(
    () => items.find((item) => item.id === activeId) ?? items[0] ?? null,
    [items, activeId],
  );

  const addFiles = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    setLoading(true);
    setError(null);
    const created: QueueItem[] = [];
    for (const file of files) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const exif: ExifSnapshot = await parseExif(bytes);
        const decoded = await decodeImage(file);
        const preview = createPreviewSource(decoded.source, decoded.width, decoded.height);
        decoded.close();
        created.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}-${created.length}`,
          file,
          name: file.name || 'pasted-image.png',
          bytes,
          exif,
          preview,
          width: decoded.width,
          height: decoded.height,
        });
      } catch (cause) {
        created.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}-${created.length}`,
          file,
          name: file.name || 'pasted-image',
          bytes: new Uint8Array(0),
          exif: await parseExif(new Uint8Array(0)),
          preview: null,
          width: 0,
          height: 0,
          error: cause instanceof Error ? cause.message : '读取失败',
        });
      }
    }
    setItems((previous) => [...previous, ...created]);
    setActiveId((previous) => previous ?? created[0]?.id ?? null);
    setLoading(false);
  }, []);

  useClipboardPaste({ onFiles: addFiles, accept: ACCEPT, multiple: true });

  const previewLayout = useMemo(() => {
    if (!activeItem || activeItem.width <= 0 || activeItem.height <= 0) return null;
    const size = previewSize(activeItem.width, activeItem.height);
    return computeFrameLayout(settings.template, size.width, size.height);
  }, [activeItem, settings.template]);

  const displayFields = useMemo(
    () =>
      activeItem
        ? composeDisplayFields(activeItem.exif, settings.overrides, settings.use35mm)
        : null,
    [activeItem, settings.overrides, settings.use35mm],
  );

  const outputLayout = useMemo(() => {
    if (!activeItem || activeItem.width <= 0 || activeItem.height <= 0) return null;
    return computeFrameLayout(settings.template, activeItem.width, activeItem.height);
  }, [activeItem, settings.template]);

  const overLimit = Boolean(
    outputLayout && outputLayout.outW * outputLayout.outH > SAFE_PIXEL_LIMIT,
  );

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas || !activeItem?.preview || !previewLayout || !displayFields) return;

    canvas.width = previewLayout.outW;
    canvas.height = previewLayout.outH;
    const color = logoColorFor(settings.template);
    void loadLogoImage(activeItem.exif.make, color, settings.logo).then((logo) => {
      if (cancelled || !canvasRef.current) return;
      const frame = renderFrame({
        source: activeItem.preview!,
        layout: previewLayout,
        fields: displayFields,
        logo,
        showLogo: settings.logo !== NO_LOGO,
        logoColor: color,
      });
      const context = canvasRef.current.getContext('2d');
      if (context) context.drawImage(frame.canvas, 0, 0);
    });
    return () => {
      cancelled = true;
    };
  }, [activeItem, previewLayout, displayFields, settings.template, settings.logo]);

  const patchSettings = useCallback((patch: Partial<ToolSettings>) => {
    setSettings((previous) => ({ ...previous, ...patch }));
  }, []);

  const patchField = useCallback((key: FieldKey, patch: Partial<ToolSettings['overrides'][FieldKey]>) => {
    setSettings((previous) => ({
      ...previous,
      overrides: {
        ...previous.overrides,
        [key]: { ...previous.overrides[key], ...patch },
      },
    }));
  }, []);

  const exportCurrent = useCallback(async () => {
    if (!activeItem || busy) return;
    setBusy(true);
    setError(null);
    try {
      const result = await encodeItem(activeItem, settings);
      download(result.bytes, safeFileName(activeItem.name, result.extension), result.mime);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '导出失败');
    } finally {
      setBusy(false);
    }
  }, [activeItem, settings, busy]);

  const exportAll = useCallback(async () => {
    if (items.length === 0 || busy) return;
    setBusy(true);
    setError(null);
    cancelRef.current = false;
    const zip = new JSZip();
    try {
      for (let index = 0; index < items.length; index += 1) {
        if (cancelRef.current) break;
        const item = items[index]!;
        setProgress(`${index + 1} / ${items.length}`);
        const result = await encodeItem(item, settings);
        zip.file(safeFileName(item.name, result.extension), result.bytes);
        // 让出事件循环，逐张释放临时位图，杜绝并发 OOM。
        await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
      }
      if (!cancelRef.current) {
        const blob = await zip.generateAsync({ type: 'blob' });
        download(new Uint8Array(await blob.arrayBuffer()), 'exif-frames.zip', 'application/zip');
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '批量导出失败');
    } finally {
      cancelRef.current = false;
      setBusy(false);
      setProgress(null);
    }
  }, [items, settings, busy]);

  return (
    <ToolLayout
      toolId="exif-frame"
      title="EXIF 摄影外框水印"
      description="无损保留原图画质，自动生成极简画廊相框与拍摄参数水印"
      runtime="wasm"
      category="image"
      icon="Camera"
      layout="split"
      headerActions={
        <div className="flex items-center gap-2">
          {busy && progress && <Badge tone="accent">{progress}</Badge>}
          <Button
            size="sm"
            variant="secondary"
            icon={<Download size={14} strokeWidth={1.8} />}
            disabled={!activeItem || busy}
            onClick={exportCurrent}
          >
            导出当前张
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Package size={14} strokeWidth={1.8} />}
            disabled={items.length === 0 || busy}
            onClick={exportAll}
          >
            全部导出 ZIP
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <QueuePanel
          items={items}
          activeId={activeItem?.id ?? null}
          loading={loading}
          onAddFiles={addFiles}
          onSelect={setActiveId}
          onRemove={(id) => setItems((previous) => previous.filter((item) => item.id !== id))}
          onClear={() => {
            setItems([]);
            setActiveId(null);
          }}
        />
        <TemplatePicker
          value={settings.template}
          onChange={(template) => patchSettings({ template })}
        />
        <FieldControls
          exif={activeItem?.exif ?? {
            make: '',
            model: '',
            lens: '',
            focalLength: '',
            focalLength35: '',
            aperture: '',
            shutter: '',
            iso: '',
            dateTime: '',
            colorSpace: 'sRGB',
            hasP3Profile: false,
            hasGps: false,
            raw: {},
          }}
          overrides={settings.overrides}
          use35mm={settings.use35mm}
          onChange={patchField}
          onUse35mmChange={(use35mm) => patchSettings({ use35mm })}
        />
        <ExportPanel
          settings={settings}
          onChange={patchSettings}
          overLimit={overLimit}
          outputPixels={outputLayout ? `${outputLayout.outW} × ${outputLayout.outH}` : '—'}
          colorSpace={activeItem?.exif.colorSpace ?? 'sRGB'}
          hasP3={activeItem?.exif.hasP3Profile ?? false}
        />
      </div>

      <div className="space-y-5">
        <PreviewStage
          canvasRef={canvasRef}
          item={activeItem}
          layout={outputLayout}
          overLimit={overLimit}
          progress={progress}
        />

        {activeItem?.exif && (
          <section className="surface-card rounded-[var(--radius-card)] p-5">
            <h2 className="text-sm font-semibold text-ink">检测到的拍摄信息</h2>
            <p className="mt-3 font-mono text-[12px] leading-relaxed text-ink-soft">
              {composeCameraTitle(activeItem.exif.make, activeItem.exif.model) || '未检测到相机信息'}
              <br />
              {[
                activeItem.exif.focalLength,
                activeItem.exif.aperture,
                activeItem.exif.shutter,
                activeItem.exif.iso,
              ].filter(Boolean).join('  ') || '未检测到拍摄参数'}
            </p>
            {activeItem.exif.hasGps && (
              <p className="mt-3 text-[11px] text-ink-faint">
                检测到 GPS 定位信息 · 导出默认剔除，可在左侧关闭该隐私开关。
              </p>
            )}
          </section>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-[var(--radius-card)] border border-accent px-4 py-3 text-[12px] text-ink">
            {error}
          </div>
        )}

        {busy && (
          <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-line px-4 py-3 text-[12px] text-ink-soft">
            <span className="flex items-center gap-2">
              <LoaderCircle size={15} className="animate-spin" />
              正在串行处理，逐张释放临时位图…
            </span>
            {items.length > 1 && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Square size={13} strokeWidth={1.8} />}
                onClick={() => {
                  cancelRef.current = true;
                }}
              >
                取消批量导出
              </Button>
            )}
          </div>
        )}
      </div>
    </ToolLayout>
  );
}
