import { Download, Grid3x3, ImagePlus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  IMAGE_ACCEPT,
  canvasToBlob,
  createCanvas,
  downloadBlob,
  loadImage,
  revokeImage,
  type LoadedImage,
} from '../../shared/utils/image';
import {
  DEFAULT_GRID_WIDTH,
  MAX_GRID_WIDTH,
  MIN_GRID_WIDTH,
  buildPerlerPattern,
  type PerlerPattern,
} from './engine/perler';

type ViewMode = 'pattern' | 'source';

const SAMPLE_EDGE = 640;
const PREVIEW_CELL = 22;
const EXPORT_MAX_AREA = 36_000_000;

interface SampledImage {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('图片解码失败'));
    image.src = url;
  });
}

/** 颜色亮度用于决定色号文字的对比色。 */
function isDarkColor(r: number, g: number, b: number): boolean {
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

function drawPattern(
  canvas: HTMLCanvasElement,
  pattern: PerlerPattern,
  options: { cell: number; showGrid: boolean; showCodes: boolean; footer: boolean },
): void {
  const { cell, showGrid, showCodes, footer } = options;
  const footerHeight = footer ? Math.max(26, Math.round(cell * 1.2)) : 0;
  canvas.width = pattern.columns * cell;
  canvas.height = pattern.rows * cell + footerHeight;
  const context = canvas.getContext('2d');
  if (!context) return;

  context.fillStyle = '#F7F7F5';
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.textAlign = 'center';
  context.textBaseline = 'middle';

  for (let row = 0; row < pattern.rows; row += 1) {
    for (let column = 0; column < pattern.columns; column += 1) {
      const color = pattern.cells[row * pattern.columns + column]!;
      const x = column * cell + cell / 2;
      const y = row * cell + cell / 2;
      const radius = cell * 0.41;

      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fillStyle = color.hex;
      context.fill();
      context.lineWidth = Math.max(0.5, cell * 0.035);
      context.strokeStyle = 'rgba(17, 19, 24, 0.22)';
      context.stroke();

      if (showCodes) {
        context.fillStyle = isDarkColor(color.r, color.g, color.b) ? '#FFFFFF' : '#111318';
        context.font = `600 ${Math.max(6, Math.round(cell * 0.29))}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
        context.fillText(color.code, x, y + 0.5);
      }
    }
  }

  if (showGrid) {
    context.strokeStyle = 'rgba(17, 19, 24, 0.14)';
    context.lineWidth = 1;
    for (let column = 0; column <= pattern.columns; column += 1) {
      const x = column * cell + 0.5;
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, pattern.rows * cell);
      context.stroke();
    }
    for (let row = 0; row <= pattern.rows; row += 1) {
      const y = row * cell + 0.5;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(pattern.columns * cell, y);
      context.stroke();
    }
  }

  if (footer) {
    context.fillStyle = 'rgba(17, 19, 24, 0.55)';
    context.textAlign = 'left';
    context.font = `${Math.max(10, Math.round(cell * 0.4))}px ui-sans-serif, system-ui, "Microsoft YaHei", sans-serif`;
    context.fillText(
      `FengTools · 拼豆图纸　${pattern.columns} × ${pattern.rows}　共 ${pattern.columns * pattern.rows} 颗`,
      Math.round(cell * 0.25),
      pattern.rows * cell + footerHeight / 2,
    );
  }
}

/** WP-5：拼豆图纸生成器 —— 上传图片、选择网格宽度并导出带色号的图纸。 */
export default function PerlerBeads() {
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [sampled, setSampled] = useState<SampledImage | null>(null);
  const [gridWidth, setGridWidth] = useState(DEFAULT_GRID_WIDTH);
  const [view, setView] = useState<ViewMode>('pattern');
  const [showGrid, setShowGrid] = useState(true);
  const [showCodes, setShowCodes] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<LoadedImage | null>(null);
  imageRef.current = image;

  useEffect(() => () => revokeImage(imageRef.current), []);

  const addFiles = useCallback(async (files: File[]) => {
    const file = files.find((candidate) => candidate.type.startsWith('image/'));
    if (!file) return;
    setError(null);
    try {
      const loaded = await loadImage(file);
      setImage((previous) => {
        revokeImage(previous);
        return loaded;
      });
      setView('pattern');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '图片读取失败');
    }
  }, []);

  const { isDragging, handleFiles, openFileDialog, inputRef } = useFileDrop({
    onFiles: addFiles,
    accept: IMAGE_ACCEPT,
    multiple: false,
  });
  useClipboardPaste({ onFiles: addFiles, accept: IMAGE_ACCEPT, multiple: false });

  // 图片变化时做一次有上限的像素采样；网格宽度变化无需重新解码图片。
  useEffect(() => {
    if (!image) {
      setSampled(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const scale = Math.min(1, SAMPLE_EDGE / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = createCanvas(width, height);
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) throw new Error('Canvas 不可用');
        const decoded = await loadImageFromUrl(image.url);
        if (cancelled) return;
        context.drawImage(decoded, 0, 0, width, height);
        const imageData = context.getImageData(0, 0, width, height);
        setSampled({ width, height, pixels: imageData.data });
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : '图片分析失败');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [image]);

  const pattern = useMemo(
    () => (sampled ? buildPerlerPattern(sampled.pixels, sampled.width, sampled.height, gridWidth) : null),
    [sampled, gridWidth],
  );

  // 实时预览：图纸视图在 canvas 内绘制，原图视图由 <img> 呈现。
  useEffect(() => {
    if (view !== 'pattern') return;
    const canvas = previewRef.current;
    if (!canvas || !pattern) return;
    const cell = Math.max(12, Math.min(PREVIEW_CELL, Math.floor(1280 / pattern.columns)));
    drawPattern(canvas, pattern, { cell, showGrid, showCodes, footer: false });
  }, [pattern, view, showGrid, showCodes]);

  const exportPng = async () => {
    if (!pattern) return;
    setBusy(true);
    setError(null);
    try {
      const area = pattern.columns * pattern.rows;
      const cell = Math.max(18, Math.min(40, Math.floor(Math.sqrt(EXPORT_MAX_AREA / Math.max(1, area)))));
      const canvas = createCanvas(1, 1);
      drawPattern(canvas, pattern, { cell, showGrid, showCodes, footer: true });
      const blob = await canvasToBlob(canvas, 'image/png');
      downloadBlob(blob, `perler-pattern-${pattern.columns}x${pattern.rows}.png`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '图纸导出失败');
    } finally {
      setBusy(false);
    }
  };

  const totalBeads = pattern ? pattern.columns * pattern.rows : 0;

  return (
    <ToolLayout
      toolId="perler-beads"
      title="拼豆图纸生成器"
      description="上传图片自动匹配经典拼豆色号，生成带网格与颗数清单的高清图纸"
      runtime="local"
      category="image"
      icon="Grid3x3"
      headerActions={
        <Button
          size="sm"
          variant="primary"
          icon={<Download size={14} />}
          disabled={!pattern || busy}
          onClick={exportPng}
        >
          {busy ? '导出中…' : '导出 PNG 图纸'}
        </Button>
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
        <PanelSection title="图片" hint={image ? `${image.width} × ${image.height}` : '未选择'}>
          <Button icon={<ImagePlus size={15} />} onClick={openFileDialog}>
            {image ? '更换图片' : '选择图片 / 拖放 / Ctrl+V'}
          </Button>
          {image && (
            <p className="truncate font-mono text-[11px] text-ink-faint" title={image.file.name}>
              {image.file.name}
            </p>
          )}
          <p className="text-[11px] leading-relaxed text-ink-faint">
            图片仅在本地解析与取色，不上传服务器。透明区域会先合成到白底再匹配色号。
          </p>
        </PanelSection>

        <PanelSection title="网格宽度" hint="16–80 颗">
          <Slider
            label="横向颗数"
            min={MIN_GRID_WIDTH}
            max={MAX_GRID_WIDTH}
            step={1}
            value={gridWidth}
            onChange={setGridWidth}
          />
          <p className="font-mono text-[11px] tabular-nums text-ink-faint">
            {pattern ? `图纸 ${pattern.columns} × ${pattern.rows} · 共 ${totalBeads} 颗` : '上传图片后显示实际尺寸'}
          </p>
        </PanelSection>

        <PanelSection title="图纸显示">
          <FluidSegmented
            layoutId="perler-view"
            ariaLabel="图纸视图"
            options={[
              { value: 'pattern', label: '图纸预览' },
              { value: 'source', label: '原图' },
            ]}
            value={view}
            onChange={setView}
          />
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-[12px] text-ink-soft">
              <span>显示网格线</span>
              <Switch checked={showGrid} onChange={setShowGrid} ariaLabel="显示网格线" />
            </div>
            <div className="flex items-center justify-between text-[12px] text-ink-soft">
              <span>显示色号</span>
              <Switch checked={showCodes} onChange={setShowCodes} ariaLabel="显示色号" />
            </div>
          </div>
        </PanelSection>

        {error && (
          <div
            role="alert"
            className="rounded-[var(--radius-control)] border border-accent/30 bg-accent-soft px-3 py-2.5 text-[12px] leading-relaxed text-accent"
          >
            {error}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-5">
        {!image || !pattern ? (
          <div className="surface-card flex min-h-80 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong p-8 text-center">
            <Grid3x3 size={34} strokeWidth={1.4} className="text-ink-faint" />
            <p className="mt-4 text-[13px] font-medium text-ink">上传图片，生成你的拼豆图纸</p>
            <p className="mt-1 max-w-md font-mono text-[11px] leading-relaxed text-ink-faint">
              48 色经典拼豆色板 · CIE Lab 最近色匹配 · 默认 29 颗宽 · 全程离线
            </p>
          </div>
        ) : (
          <>
            <div className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">
                  {view === 'pattern' ? '图纸预览' : '原图预览'}
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  {pattern.columns} × {pattern.rows} 颗 · {pattern.counts.length} 色
                </span>
              </div>
              <div className="darkroom-canvas flex min-h-48 items-center justify-center overflow-auto rounded-[var(--radius-control)] border border-line p-4">
                {view === 'pattern' ? (
                  <canvas
                    ref={previewRef}
                    aria-label="拼豆图纸预览"
                    className="block max-h-[70vh] max-w-full rounded-[6px] shadow-[var(--shadow-panel)]"
                  />
                ) : (
                  <img
                    src={image.url}
                    alt="原图"
                    className="block max-h-[70vh] max-w-full rounded-[6px] shadow-[var(--shadow-panel)]"
                  />
                )}
              </div>
            </div>

            <div className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">色号颗数清单</h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  共 {totalBeads} 颗 · {pattern.counts.length} 色
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {pattern.counts.map((entry) => (
                  <div
                    key={entry.code}
                    className="flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-2"
                  >
                    <span
                      aria-hidden="true"
                      className="h-5 w-5 shrink-0 rounded-full border border-line-strong"
                      style={{ backgroundColor: entry.hex }}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-mono text-[11px] font-semibold text-ink">
                        {entry.code}
                      </span>
                      <span className="block truncate text-[11px] text-ink-faint">{entry.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[12px] tabular-nums text-ink">
                      {entry.count}
                    </span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
                色号按颗数从多到少排列；导出 PNG 时会附带网格、色号（按当前开关）与图纸尺寸页脚。
              </p>
            </div>
          </>
        )}
      </div>
    </ToolLayout>
  );
}
