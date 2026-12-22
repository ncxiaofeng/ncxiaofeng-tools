import { Download, FileArchive, Grid3x3, ImagePlus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { DropOverlay } from '../../shared/components/DropOverlay';
import { PanelSection } from '../../shared/components/PanelSection';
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
  type LoadedImage,
} from '../../shared/utils/image';
import { computeGridSlices, GRID_PRESETS, type SliceRect } from './engine/slices';

const PRESET_OPTIONS = [
  ...GRID_PRESETS.map((preset) => ({ value: preset.id, label: preset.label })),
  { value: 'custom', label: '自定义' },
] as const;

type PresetValue = (typeof PRESET_OPTIONS)[number]['value'];

export default function GridSplit() {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [preset, setPreset] = useState<PresetValue>('3x3');
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [squareCrop, setSquareCrop] = useState(true);
  const [gap, setGap] = useState(8);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<LoadedImage | null>(null);
  imageRef.current = image;

  const addFiles = useCallback(async (files: File[]) => {
    const file = files.find((candidate) => candidate.type.startsWith('image/'));
    if (!file) return;
    try {
      const loaded = await loadImage(file);
      setImage((previous) => {
        revokeImage(previous);
        return loaded;
      });
      setSelectedIndex(0);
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

  const plan = useMemo(
    () => (image ? computeGridSlices(image.width, image.height, { rows, cols, squareCrop, gap }) : null),
    [image, rows, cols, squareCrop, gap],
  );

  // 绘制带间距的预览画布
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !image || !plan) return;
    const maxWidth = 720;
    const scale = Math.min(1, maxWidth / plan.previewWidth);
    canvas.width = Math.round(plan.previewWidth * scale);
    canvas.height = Math.round(plan.previewHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    const img = new Image();
    img.onload = () => {
      plan.slices.forEach((slice, index) => {
        const rect = plan.previewRects[index]!;
        context.drawImage(
          img,
          plan.sourceCrop.x + slice.x,
          plan.sourceCrop.y + slice.y,
          slice.width,
          slice.height,
          Math.round(rect.x * scale),
          Math.round(rect.y * scale),
          Math.round(rect.width * scale),
          Math.round(rect.height * scale),
        );
        if (index === selectedIndex) {
          context.strokeStyle = '#D93829';
          context.lineWidth = 2;
          context.strokeRect(
            Math.round(rect.x * scale) + 1,
            Math.round(rect.y * scale) + 1,
            Math.round(rect.width * scale) - 2,
            Math.round(rect.height * scale) - 2,
          );
        }
      });
    };
    img.src = image.url;
  }, [image, plan, selectedIndex]);

  const onPresetChange = (value: PresetValue) => {
    setPreset(value);
    const found = GRID_PRESETS.find((item) => item.id === value);
    if (found) {
      setRows(found.rows);
      setCols(found.cols);
    }
  };

  const renderSliceBlob = async (slice: SliceRect): Promise<Blob> => {
    if (!image || !plan) throw new Error('请先添加图片');
    const canvas = createCanvas(slice.width, slice.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 不可用');
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('图片解码失败'));
      img.src = image.url;
    });
    context.drawImage(
      img,
      plan.sourceCrop.x + slice.x,
      plan.sourceCrop.y + slice.y,
      slice.width,
      slice.height,
      0,
      0,
      slice.width,
      slice.height,
    );
    return canvasToBlob(canvas, 'image/png');
  };

  const downloadOne = async (index: number) => {
    if (!image || !plan) return;
    setBusy(true);
    try {
      const blob = await renderSliceBlob(plan.slices[index]!);
      downloadBlob(blob, replaceExtension(image.file.name, `png`).replace(/(\.png)$/, `-${index + 1}$1`));
    } finally {
      setBusy(false);
    }
  };

  const downloadAll = async () => {
    if (!image || !plan) return;
    setBusy(true);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('图片解码失败'));
        img.src = image.url;
      });
      const entries: { name: string; data: Blob }[] = [];
      for (const slice of plan.slices) {
        const canvas = createCanvas(slice.width, slice.height);
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas 不可用');
        context.drawImage(
          img,
          plan.sourceCrop.x + slice.x,
          plan.sourceCrop.y + slice.y,
          slice.width,
          slice.height,
          0,
          0,
          slice.width,
          slice.height,
        );
        entries.push({
          name: `${replaceExtension(image.file.name, 'png').replace(/\.png$/, '')}-r${slice.row + 1}-c${slice.col + 1}.png`,
          data: await canvasToBlob(canvas, 'image/png'),
        });
      }
      downloadBlob(await buildZip(entries), replaceExtension(image.file.name, 'zip'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolLayout
      toolId="grid-split"
      title="九宫格与多宫格切图"
      description="按预设或自定义行列精准切片，支持居中正方形裁切与间距预览"
      runtime="local"
      category="image"
      icon="Grid3x3"
      headerActions={
        image ? (
          <>
            <Button size="sm" icon={<Download size={14} />} onClick={() => downloadOne(selectedIndex)} disabled={busy}>
              下载当前格
            </Button>
            <Button size="sm" variant="primary" icon={<FileArchive size={14} />} onClick={downloadAll} disabled={busy}>
              打包 ZIP
            </Button>
          </>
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
        <PanelSection title="图片来源" hint={image ? `${image.width}×${image.height}` : '单张'}>
          <Button icon={<ImagePlus size={15} />} onClick={openFileDialog} disabled={busy}>
            选择图片 / 拖放 / Ctrl+V
          </Button>
          {image && (
            <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 text-[12px]">
              <span className="truncate text-ink">{image.file.name}</span>
              <button
                type="button"
                aria-label="移除图片"
                onClick={() => {
                  revokeImage(image);
                  setImage(null);
                }}
                className="text-ink-faint transition-natural hover:text-accent"
              >
                <Trash2 size={14} />
              </button>
            </div>
          )}
        </PanelSection>

        <PanelSection title="切分方式">
          <FluidSegmented
            layoutId="grid-preset"
            ariaLabel="切分预设"
            options={PRESET_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
            value={preset}
            onChange={onPresetChange}
            compact
          />
          <div className="grid grid-cols-2 gap-3">
            <Slider
              label="行数"
              min={1}
              max={6}
              value={rows}
              onChange={(value) => {
                setRows(value);
                setPreset('custom');
              }}
            />
            <Slider
              label="列数"
              min={1}
              max={6}
              value={cols}
              onChange={(value) => {
                setCols(value);
                setPreset('custom');
              }}
            />
          </div>
        </PanelSection>

        <PanelSection title="裁切与预览">
          <div className="flex items-center justify-between text-[13px] text-ink-soft">
            <span>居中正方形裁切</span>
            <Switch
              checked={squareCrop}
              onChange={setSquareCrop}
              ariaLabel="居中正方形裁切"
            />
          </div>
          <Slider label="预览间隙" min={0} max={24} value={gap} onChange={setGap} />
          <p className="text-[12px] leading-relaxed text-ink-faint">
            间隙仅用于预览；每格导出仍为原分辨率无损 PNG，完整覆盖裁剪区。
          </p>
        </PanelSection>
      </div>

      <div className="flex flex-col gap-4">
        {!image || !plan ? (
          <div className="surface-card flex min-h-80 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong p-8 text-center">
            <Grid3x3 size={30} strokeWidth={1.5} className="text-ink-faint" />
            <p className="mt-4 text-[13px] font-medium text-ink">拖入一张图片开始切图</p>
            <p className="mt-1 font-mono text-[11px] text-ink-faint">支持 Ctrl / ⌘ + V 粘贴 · 全程离线</p>
          </div>
        ) : (
          <>
            <div className="darkroom-canvas flex min-h-72 items-center justify-center overflow-auto rounded-[var(--radius-card)] border border-line p-5">
              <canvas ref={previewRef} className="max-w-full rounded-[6px] shadow-[var(--shadow-panel)]" />
            </div>
            <div className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-[13px] font-semibold text-ink">切片网格</h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  {plan.slices.length} 格 · 裁剪区 {plan.sourceCrop.width}×{plan.sourceCrop.height} · {formatBytes(image.file.size)}
                </span>
              </div>
              <div
                className="grid gap-1.5"
                style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
              >
                {plan.slices.map((slice, index) => (
                  <button
                    key={slice.index}
                    type="button"
                    onClick={() => setSelectedIndex(index)}
                    onDoubleClick={() => downloadOne(index)}
                    className={`rounded-[var(--radius-control)] border px-2 py-2 text-center font-mono text-[11px] tabular-nums transition-natural ${
                      selectedIndex === index
                        ? 'border-accent bg-accent-soft text-ink'
                        : 'border-line bg-elevated text-ink-soft hover:border-line-strong'
                    }`}
                  >
                    {slice.row + 1}-{slice.col + 1}
                    <span className="ml-1 text-ink-faint">
                      {slice.width}×{slice.height}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </ToolLayout>
  );
}
