import { Download, LoaderCircle, Package, Square } from 'lucide-react';
import JSZip from 'jszip';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Filmstrip,
  PreviewStage,
  StudioPanel,
  type PreviewZoom,
  type StudioTab,
} from './components';
import { parseExif, type ExifSnapshot } from './engine/exifParser';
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
import {
  computeFrameLayout,
  isMobileUserAgent,
  previewSize,
  shouldShowSafetyNotice,
  type FrameLayoutOptions,
} from './templates';
import { NO_LOGO } from './templates/brandLogos';
import type { TemplateId } from './templates';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { useClipboardPaste } from '../../shared/hooks/useClipboardPaste';
import { pointerGlowLeave, pointerGlowMove } from '../../shared/hooks/usePointerGlow';
import { Badge, Button } from '../../shared/ui';
import {
  defaultSettings,
  type FieldKey,
  type OutputFormat,
  type QueueItem,
  type ToolSettings,
} from './types';

const ACCEPT = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp';

const EMPTY_EXIF: ExifSnapshot = {
  make: '',
  rawMake: '',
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
};

function isDarkTemplate(template: TemplateId): boolean {
  return template === 'pro-bar-dark' || template === 'dark-gallery' || template === 'glass-float';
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
async function encodeItem(
  item: QueueItem,
  settings: ToolSettings,
  options: FrameLayoutOptions,
): Promise<EncodedResult> {
  const decoded = await decodeImage(item.file);
  try {
    const plan = settings.safeScale
      ? buildSafeExportPlan(settings.template, decoded.width, decoded.height, undefined, options)
      : {
          layout: computeFrameLayout(settings.template, decoded.width, decoded.height, options),
          sourceWidth: decoded.width,
          sourceHeight: decoded.height,
        };

    let source = decoded.source;
    if (plan.sourceWidth !== decoded.width || plan.sourceHeight !== decoded.height) {
      const scaled = createFrameCanvas(plan.sourceWidth, plan.sourceHeight);
      scaled.ctx.drawImage(decoded.source, 0, 0, plan.sourceWidth, plan.sourceHeight);
      source = scaled.canvas;
    }

    const logo = await loadLogoImage(
      item.exif.make,
      settings.logoMode,
      settings.logo,
      isDarkTemplate(settings.template),
    );
    const frame = renderFrame({
      source,
      layout: plan.layout,
      fields: composeDisplayFields(item.exif, settings.overrides, settings.use35mm),
      logo,
      showLogo: settings.logoMode !== NO_LOGO,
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
 * WP-2.1 旗舰工作台：6 套模板、Studio 全宽布局、官方矢量品牌标、
 * 逐项 EXIF 覆写、双通道渲染、无损元数据回写与串行 ZIP 导出。
 */
export default function ExifFrameTool() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [settings, setSettings] = useState<ToolSettings>(defaultSettings);
  const [activeTab, setActiveTab] = useState<StudioTab>('style');
  const [zoomMode, setZoomMode] = useState<PreviewZoom>('fit');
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

  const exif = activeItem?.exif ?? EMPTY_EXIF;

  const frameOptions = useMemo<FrameLayoutOptions>(
    () => ({
      frameScale: settings.frameScale,
      fontScale: settings.fontScale,
      aspectRatio: settings.aspectRatio,
    }),
    [settings.frameScale, settings.fontScale, settings.aspectRatio],
  );

  const addFiles = useCallback(async (files: File[]) => {
    if (files.length === 0) return;
    setLoading(true);
    setError(null);
    const created: QueueItem[] = [];
    for (const file of files) {
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const parsed: ExifSnapshot = await parseExif(bytes);
        const decoded = await decodeImage(file);
        const preview = createPreviewSource(decoded.source, decoded.width, decoded.height);
        decoded.close();
        created.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2)}-${created.length}`,
          file,
          name: file.name || 'pasted-image.png',
          bytes,
          exif: parsed,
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
          exif: EMPTY_EXIF,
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
    return computeFrameLayout(settings.template, size.width, size.height, frameOptions);
  }, [activeItem, settings.template, frameOptions]);

  const displayFields = useMemo(
    () => composeDisplayFields(exif, settings.overrides, settings.use35mm),
    [exif, settings.overrides, settings.use35mm],
  );

  const outputLayout = useMemo(() => {
    if (!activeItem || activeItem.width <= 0 || activeItem.height <= 0) return null;
    return computeFrameLayout(settings.template, activeItem.width, activeItem.height, frameOptions);
  }, [activeItem, settings.template, frameOptions]);

  const overLimit = Boolean(
    outputLayout && outputLayout.outW * outputLayout.outH > 16_700_000,
  );

  const showSafetyNotice = Boolean(
    outputLayout &&
      shouldShowSafetyNotice(
        outputLayout.outW,
        outputLayout.outH,
        isMobileUserAgent(typeof navigator === 'undefined' ? '' : navigator.userAgent),
      ),
  );

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas || !activeItem?.preview || !previewLayout) return;

    canvas.width = previewLayout.outW;
    canvas.height = previewLayout.outH;
    void loadLogoImage(
      activeItem.exif.make,
      settings.logoMode,
      settings.logo,
      isDarkTemplate(settings.template),
    ).then((logo) => {
      if (cancelled || !canvasRef.current) return;
      const frame = renderFrame({
        source: activeItem.preview!,
        layout: previewLayout,
        fields: displayFields,
        logo,
        showLogo: settings.logoMode !== NO_LOGO,
      });
      const context = canvasRef.current.getContext('2d');
      if (context) context.drawImage(frame.canvas, 0, 0);
    });
    return () => {
      cancelled = true;
    };
  }, [activeItem, previewLayout, displayFields, settings.template, settings.logo, settings.logoMode]);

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
      const result = await encodeItem(activeItem, settings, frameOptions);
      download(result.bytes, safeFileName(activeItem.name, result.extension), result.mime);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '导出失败');
    } finally {
      setBusy(false);
    }
  }, [activeItem, settings, frameOptions, busy]);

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
        const result = await encodeItem(item, settings, frameOptions);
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
  }, [items, settings, frameOptions, busy]);

  const originalPixels = activeItem ? `${activeItem.width} × ${activeItem.height}` : '—';
  const outputPixels = outputLayout ? `${outputLayout.outW} × ${outputLayout.outH}` : '—';
  const fileSize = activeItem ? `${(activeItem.file.size / 1024 / 1024).toFixed(2)} MB` : '—';

  return (
    <ToolLayout
      toolId="exif-frame"
      title="EXIF 摄影外框水印"
      description="无损保留原图画质，自动生成专业底栏与拍摄参数水印"
      runtime="wasm"
      category="image"
      icon="Camera"
      layout="studio"
      headerActions={
        <div className="flex items-center gap-1.5">
          {busy && progress && <Badge tone="accent">{progress}</Badge>}
          <Button
            size="sm"
            variant="secondary"
            icon={<Download size={14} strokeWidth={1.8} />}
            disabled={!activeItem || busy}
            onClick={exportCurrent}
            onPointerMove={pointerGlowMove}
            onPointerLeave={pointerGlowLeave}
            className="pointer-glow shadow-[var(--rim-light)]"
          >
            导出当前张
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Package size={14} strokeWidth={1.8} />}
            disabled={items.length === 0 || busy}
            onClick={exportAll}
            onPointerMove={pointerGlowMove}
            onPointerLeave={pointerGlowLeave}
            className="pointer-glow shadow-[var(--rim-light)]"
          >
            全部导出 ZIP
          </Button>
        </div>
      }
    >
      <div className="flex min-h-0 min-w-0 flex-col overflow-hidden bg-canvas max-lg:min-h-[60vh]">
        {error && (
          <div className="flex shrink-0 items-center gap-2 border-b border-line bg-elevated px-3 py-1.5 text-[11px] text-ink-soft">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
            {error}
          </div>
        )}
        {busy && (
          <div className="flex shrink-0 items-center justify-between border-b border-line bg-elevated px-3 py-1.5 text-[11px] text-ink-soft">
            <span className="flex items-center gap-2">
              <LoaderCircle size={12} className="animate-spin" />
              正在串行处理，逐张释放临时位图…
            </span>
            {items.length > 1 && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Square size={12} strokeWidth={1.8} />}
                onClick={() => {
                  cancelRef.current = true;
                }}
              >
                取消批量导出
              </Button>
            )}
          </div>
        )}
        <PreviewStage
          canvasRef={canvasRef}
          item={activeItem}
          layout={outputLayout}
          overLimit={overLimit}
          progress={progress}
          zoomMode={zoomMode}
          onZoomModeChange={setZoomMode}
          showSafetyNotice={showSafetyNotice}
        />
        <Filmstrip
          items={items}
          activeId={activeItem?.id ?? null}
          loading={loading}
          onAddFiles={addFiles}
          onSelect={setActiveId}
          onRemove={(id) => setItems((previous) => previous.filter((item) => item.id !== id))}
          originalPixels={originalPixels}
          outputPixels={outputPixels}
          colorSpace={exif.colorSpace}
          fileSize={fileSize}
        />
      </div>

      <StudioPanel
        activeTab={activeTab}
        onTabChange={setActiveTab}
        settings={settings}
        exif={exif}
        overLimit={overLimit}
        showSafetyNotice={showSafetyNotice}
        outputPixels={outputPixels}
        onSettingsChange={patchSettings}
        onTemplateChange={(template) => patchSettings({ template })}
        onFieldChange={patchField}
        onUse35mmChange={(use35mm) => patchSettings({ use35mm })}
      />
    </ToolLayout>
  );
}
