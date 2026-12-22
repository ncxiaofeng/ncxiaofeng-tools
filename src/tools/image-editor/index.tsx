import { Download, FlipHorizontal2, FlipVertical2, ImagePlus, RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { DropOverlay } from '../../shared/components/DropOverlay';
import { PanelSection } from '../../shared/components/PanelSection';
import { useClipboardPaste } from '../../shared/hooks/useClipboardPaste';
import { useFileDrop } from '../../shared/hooks/useFileDrop';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import {
  canvasToBlob,
  createCanvas,
  downloadBlob,
  IMAGE_ACCEPT,
  loadImage,
  replaceExtension,
  revokeImage,
  type LoadedImage,
} from '../../shared/utils/image';
import {
  clampCrop,
  CROP_PRESETS,
  DEFAULT_FILTERS,
  filterCss,
  fitCropToRatio,
  orientedSize,
  type CropRect,
  type EditorFilters,
} from './engine/render';

type ExportFormat = 'png' | 'jpeg' | 'webp';
type DragMode = 'move' | 'nw' | 'ne' | 'sw' | 'se';

interface DragState {
  mode: DragMode;
  startX: number;
  startY: number;
  startCrop: CropRect;
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片解码失败'));
    img.src = url;
  });
}

export default function ImageEditor() {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [rotation, setRotation] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [filters, setFilters] = useState<EditorFilters>(DEFAULT_FILTERS);
  const [presetId, setPresetId] = useState('free');
  const [crop, setCrop] = useState<CropRect | null>(null);
  const [format, setFormat] = useState<ExportFormat>('png');
  const [quality, setQuality] = useState(92);
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<LoadedImage | null>(null);
  const dragRef = useRef<DragState | null>(null);
  imageRef.current = image;

  const addFiles = useCallback(async (files: File[]) => {
    const file = files.find((candidate) => candidate.type.startsWith('image/'));
    if (!file) return;
    try {
      const loaded = await loadImage(file);
      setImage((prev) => {
        revokeImage(prev);
        return loaded;
      });
      setRotation(0);
      setFlipH(false);
      setFlipV(false);
      setFilters(DEFAULT_FILTERS);
      setPresetId('free');
      setCrop({ x: 0, y: 0, width: loaded.width, height: loaded.height });
    } catch {
      // 忽略无法解码的文件
    }
  }, []);

  const { isDragging, handleFiles, openFileDialog, inputRef } = useFileDrop({
    onFiles: addFiles,
    accept: IMAGE_ACCEPT,
    disabled: busy,
  });
  useClipboardPaste({ onFiles: addFiles, accept: IMAGE_ACCEPT, multiple: false, disabled: busy });

  useEffect(() => () => revokeImage(imageRef.current), []);

  const preset = CROP_PRESETS.find((item) => item.id === presetId) ?? CROP_PRESETS[0]!;
  const ratio = preset.ratio;
  const oriented = image ? orientedSize(image.width, image.height, rotation) : null;
  const scale = oriented ? Math.min(1, 760 / oriented.width, 560 / oriented.height) : 1;
  const displayW = oriented ? Math.round(oriented.width * scale) : 0;
  const displayH = oriented ? Math.round(oriented.height * scale) : 0;

  // 旋转后同步裁剪框到新尺寸
  useEffect(() => {
    if (!image || !oriented) return;
    setCrop((prev) =>
      clampCrop(prev ?? fitCropToRatio(oriented.width, oriented.height, ratio), oriented.width, oriented.height, ratio),
    );
  }, [image, oriented?.width, oriented?.height, ratio]);

  // 绘制变换后的预览位图
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !image || !oriented || displayW === 0 || displayH === 0) return;
    canvas.width = displayW;
    canvas.height = displayH;
    const context = canvas.getContext('2d');
    if (!context) return;
    let cancelled = false;
    (async () => {
      const img = await loadImageFromUrl(image.url);
      if (cancelled) return;
      context.save();
      context.translate(displayW / 2, displayH / 2);
      context.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      context.rotate((rotation * Math.PI) / 180);
      context.drawImage(
        img,
        (-image.width * scale) / 2,
        (-image.height * scale) / 2,
        image.width * scale,
        image.height * scale,
      );
      context.restore();
    })();
    return () => {
      cancelled = true;
    };
  }, [image, oriented, displayW, displayH, rotation, flipH, flipV, scale]);

  const onPresetChange = (id: string) => {
    setPresetId(id);
    if (!oriented) return;
    const nextRatio = CROP_PRESETS.find((item) => item.id === id)?.ratio ?? null;
    setCrop(fitCropToRatio(oriented.width, oriented.height, nextRatio));
  };

  const onDragStart = (mode: DragMode) => (event: PointerEvent<HTMLElement>) => {
    if (!crop) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { mode, startX: event.clientX, startY: event.clientY, startCrop: crop };
  };

  const onDragMove = (event: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || !oriented) return;
    const dx = (event.clientX - drag.startX) / scale;
    const dy = (event.clientY - drag.startY) / scale;
    const start = drag.startCrop;

    if (drag.mode === 'move') {
      setCrop(
        clampCrop(
          { ...start, x: start.x + dx, y: start.y + dy },
          oriented.width,
          oriented.height,
          ratio,
        ),
      );
      return;
    }

    const dirX = drag.mode.endsWith('e') ? 1 : -1;
    const dirY = drag.mode.startsWith('s') ? 1 : -1;
    const anchorX = dirX === 1 ? start.x : start.x + start.width;
    const anchorY = dirY === 1 ? start.y : start.y + start.height;
    const maxW = dirX === 1 ? oriented.width - anchorX : anchorX;
    const maxH = dirY === 1 ? oriented.height - anchorY : anchorY;
    let width = Math.max(16, Math.min(maxW, start.width + dirX * dx));
    let height = Math.max(16, Math.min(maxH, start.height + dirY * dy));
    if (ratio !== null && ratio > 0) {
      height = Math.min(maxH, width / ratio);
      width = Math.min(maxW, height * ratio);
      height = width / ratio;
    }
    const next: CropRect = {
      x: dirX === 1 ? anchorX : anchorX - width,
      y: dirY === 1 ? anchorY : anchorY - height,
      width,
      height,
    };
    setCrop(clampCrop(next, oriented.width, oriented.height, ratio));
  };

  const onDragEnd = (event: PointerEvent<HTMLElement>) => {
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const exportImage = async () => {
    if (!image || !oriented || !crop) return;
    setBusy(true);
    try {
      const img = await loadImageFromUrl(image.url);
      const full = createCanvas(oriented.width, oriented.height);
      const fullCtx = full.getContext('2d');
      if (!fullCtx) throw new Error('Canvas 不可用');
      fullCtx.filter = filterCss(filters);
      fullCtx.save();
      fullCtx.translate(oriented.width / 2, oriented.height / 2);
      fullCtx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      fullCtx.rotate((rotation * Math.PI) / 180);
      fullCtx.drawImage(img, -image.width / 2, -image.height / 2, image.width, image.height);
      fullCtx.restore();

      const output = createCanvas(crop.width, crop.height);
      const outCtx = output.getContext('2d');
      if (!outCtx) throw new Error('Canvas 不可用');
      outCtx.drawImage(full, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);

      const mime = format === 'png' ? 'image/png' : format === 'jpeg' ? 'image/jpeg' : 'image/webp';
      const blob = await canvasToBlob(output, mime, format === 'png' ? undefined : quality / 100);
      downloadBlob(blob, replaceExtension(image.file.name, format));
    } finally {
      setBusy(false);
    }
  };

  const setFilter = (key: keyof EditorFilters, value: number) =>
    setFilters((prev) => ({ ...prev, [key]: value }));

  const resetFilters = () => setFilters(DEFAULT_FILTERS);

  return (
    <ToolLayout
      toolId="image-editor"
      title="图片裁剪、旋转与调色"
      description="交互式裁剪框、预设画幅、90° 旋转翻转与实时滤镜，原分辨率导出"
      runtime="local"
      category="image"
      icon="Crop"
      headerActions={
        image ? (
          <Button size="sm" variant="primary" icon={<Download size={14} />} onClick={exportImage} disabled={busy}>
            导出 {format.toUpperCase()}
          </Button>
        ) : undefined
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="sr-only"
        onChange={(event) => {
          handleFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
      <DropOverlay isDragging={isDragging} />

      <div className="flex flex-col gap-5">
        <PanelSection title="图片来源" hint={oriented ? `${oriented.width}×${oriented.height}` : '单张'}>
          <Button icon={<ImagePlus size={15} />} onClick={openFileDialog} disabled={busy}>
            选择图片 / 拖放 / Ctrl+V
          </Button>
          {image && (
            <div className="flex items-center justify-between gap-2 text-[12px]">
              <span className="truncate text-ink">{image.file.name}</span>
              <button
                type="button"
                aria-label="移除图片"
                onClick={() => {
                  revokeImage(image);
                  setImage(null);
                  setCrop(null);
                }}
                className="text-ink-faint hover:text-accent"
              >
                <Trash2 size={14} />
              </button>
            </div>
          )}
        </PanelSection>

        <PanelSection title="裁剪比例">
          <div className="flex flex-wrap gap-1.5">
            {CROP_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onPresetChange(item.id)}
                className={`rounded-[var(--radius-pill)] border px-2.5 py-1 text-[12px] transition-natural ${
                  presetId === item.id
                    ? 'border-accent bg-accent-soft text-ink'
                    : 'border-line bg-elevated text-ink-soft hover:border-line-strong'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          {crop && <p className="font-mono text-[11px] tabular-nums text-ink-faint">裁剪 {crop.width}×{crop.height} px</p>}
        </PanelSection>

        <PanelSection title="旋转与翻转" hint={`${rotation}°`}>
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" icon={<RotateCcw size={14} />} onClick={() => setRotation((r) => (r + 270) % 360)} disabled={!image}>
              逆时针 90°
            </Button>
            <Button size="sm" icon={<RotateCw size={14} />} onClick={() => setRotation((r) => (r + 90) % 360)} disabled={!image}>
              顺时针 90°
            </Button>
            <Button size="sm" icon={<FlipHorizontal2 size={14} />} onClick={() => setFlipH((v) => !v)} disabled={!image}>
              水平翻转
            </Button>
            <Button size="sm" icon={<FlipVertical2 size={14} />} onClick={() => setFlipV((v) => !v)} disabled={!image}>
              垂直翻转
            </Button>
          </div>
        </PanelSection>

        <PanelSection title="实时调色">
          <Slider label="亮度" min={20} max={200} value={filters.brightness} onChange={(v) => setFilter('brightness', v)} />
          <Slider label="对比度" min={20} max={200} value={filters.contrast} onChange={(v) => setFilter('contrast', v)} />
          <Slider label="饱和度" min={0} max={200} value={filters.saturate} onChange={(v) => setFilter('saturate', v)} />
          <Slider label="灰度" min={0} max={100} value={filters.grayscale} onChange={(v) => setFilter('grayscale', v)} />
          <Slider label="复古暖色" min={0} max={100} value={filters.sepia} onChange={(v) => setFilter('sepia', v)} />
          <Button size="sm" variant="ghost" onClick={resetFilters}>
            重置滤镜
          </Button>
        </PanelSection>

        <PanelSection title="导出格式">
          <FluidSegmented
            layoutId="editor-format"
            ariaLabel="导出格式"
            options={[
              { value: 'png', label: 'PNG 无损' },
              { value: 'jpeg', label: 'JPEG' },
              { value: 'webp', label: 'WebP' },
            ]}
            value={format}
            onChange={setFormat}
            compact
          />
          {format !== 'png' && (
            <Slider label="导出画质" min={10} max={100} value={quality} onChange={setQuality} />
          )}
        </PanelSection>
      </div>

      <div className="flex flex-col gap-4">
        {!image || !oriented || !crop ? (
          <div className="surface-card flex min-h-96 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong p-8 text-center">
            <ImagePlus size={30} strokeWidth={1.5} className="text-ink-faint" />
            <p className="mt-4 text-[13px] font-medium text-ink">拖入一张图片开始裁剪与调色</p>
            <p className="mt-1 font-mono text-[11px] text-ink-faint">拖拽裁剪框或四角调整 · 全程离线</p>
          </div>
        ) : (
          <div className="darkroom-canvas flex min-h-96 items-center justify-center overflow-auto rounded-[var(--radius-card)] border border-line p-6">
            <div
              className="relative shrink-0"
              style={{ width: displayW, height: displayH }}
              onPointerMove={onDragMove}
              onPointerUp={onDragEnd}
              onPointerCancel={onDragEnd}
            >
              <canvas
                ref={previewRef}
                className="block"
                style={{ width: displayW, height: displayH, filter: filterCss(filters) }}
              />
              <div
                onPointerDown={onDragStart('move')}
                className="absolute cursor-move border-2 border-accent"
                style={{
                  left: crop.x * scale,
                  top: crop.y * scale,
                  width: crop.width * scale,
                  height: crop.height * scale,
                  boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.55)',
                }}
              >
                <span className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-30">
                  {Array.from({ length: 9 }, (_, index) => (
                    <span key={index} className="border-[0.5px] border-white" />
                  ))}
                </span>
                {(['nw', 'ne', 'sw', 'se'] as const).map((corner) => (
                  <span
                    key={corner}
                    role="button"
                    tabIndex={0}
                    aria-label={`调整裁剪框 ${corner}`}
                    onPointerDown={onDragStart(corner)}
                    className={`absolute h-3.5 w-3.5 rounded-[3px] border border-[var(--frame-black)] bg-accent ${
                      corner.includes('n') ? 'top-[-7px]' : 'bottom-[-7px]'
                    } ${corner.includes('w') ? 'left-[-7px]' : 'right-[-7px]'} ${
                      corner === 'nw' || corner === 'se' ? 'cursor-nwse-resize' : 'cursor-nesw-resize'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </ToolLayout>
  );
}
