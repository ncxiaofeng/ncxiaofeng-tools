import { ArrowDown, ArrowUp, Download, ImagePlus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { DropOverlay } from '../../shared/components/DropOverlay';
import { PanelSection } from '../../shared/components/PanelSection';
import { useClipboardPaste } from '../../shared/hooks/useClipboardPaste';
import { useFileDrop } from '../../shared/hooks/useFileDrop';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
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
import {
  BACKGROUND_COLORS,
  computeStitchLayout,
  type StitchAlign,
  type StitchAlignment,
  type StitchBackground,
  type StitchDirection,
} from './engine/layout';

interface StitchItem {
  id: number;
  loaded: LoadedImage;
}

export default function ImageStitch() {
  const [items, setItems] = useState<StitchItem[]>([]);
  const [direction, setDirection] = useState<StitchDirection>('vertical');
  const [align, setAlign] = useState<StitchAlign>('uniform');
  const [alignment, setAlignment] = useState<StitchAlignment>('center');
  const [gap, setGap] = useState(0);
  const [background, setBackground] = useState<StitchBackground>('white');
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  const itemsRef = useRef<StitchItem[]>([]);
  itemsRef.current = items;
  const previewRef = useRef<HTMLCanvasElement>(null);

  const addFiles = useCallback(async (files: File[]) => {
    const candidates = files.filter((file) => file.type.startsWith('image/'));
    if (candidates.length === 0) return;
    setBusy(true);
    const created: StitchItem[] = [];
    for (const file of candidates) {
      try {
        created.push({ id: nextId.current++, loaded: await loadImage(file) });
      } catch {
        // 跳过无法解码的文件
      }
    }
    setItems((prev) => [...prev, ...created]);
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

  const layout = useMemo(
    () => computeStitchLayout(items.map((item) => ({ width: item.loaded.width, height: item.loaded.height })), {
      direction,
      align,
      gap,
      alignment,
    }),
    [items, direction, align, gap, alignment],
  );

  // 预览画布（等比缩小显示，导出仍按 layout 原始尺寸 1:1 绘制）
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || items.length === 0 || layout.width === 0 || layout.height === 0) return;
    const scale = Math.min(1, 760 / layout.width, 560 / layout.height);
    canvas.width = Math.max(1, Math.round(layout.width * scale));
    canvas.height = Math.max(1, Math.round(layout.height * scale));
    const context = canvas.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = BACKGROUND_COLORS[background];
    context.fillRect(0, 0, canvas.width, canvas.height);

    let cancelled = false;
    (async () => {
      for (const placement of layout.placements) {
        const item = items[placement.index];
        if (!item) continue;
        const img = await loadImageFromUrlSafe(item.loaded.url);
        if (cancelled) return;
        context.drawImage(
          img,
          placement.x * scale,
          placement.y * scale,
          placement.width * scale,
          placement.height * scale,
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [items, layout, background]);

  const renderFullCanvas = async (): Promise<HTMLCanvasElement> => {
    if (items.length === 0) throw new Error('请先添加图片');
    const canvas = createCanvas(layout.width, layout.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 不可用');
    if (background !== 'transparent') {
      context.fillStyle = BACKGROUND_COLORS[background];
      context.fillRect(0, 0, layout.width, layout.height);
    }
    for (const placement of layout.placements) {
      const item = items[placement.index];
      if (!item) continue;
      const img = await loadImageFromUrlSafe(item.loaded.url);
      context.drawImage(img, placement.x, placement.y, placement.width, placement.height);
    }
    return canvas;
  };

  const exportZip = async () => {
    if (items.length === 0) return;
    setBusy(true);
    try {
      const canvas = await renderFullCanvas();
      const blob = await canvasToBlob(canvas, 'image/png');
      downloadBlob(
        await buildZip([{ name: replaceExtension(items[0]!.loaded.file.name, 'png'), data: blob }]),
        'stitched-images.zip',
      );
    } finally {
      setBusy(false);
    }
  };

  const exportSingle = async () => {
    if (items.length === 0) return;
    setBusy(true);
    try {
      const canvas = await renderFullCanvas();
      downloadBlob(await canvasToBlob(canvas, 'image/png'), 'stitched.png');
    } finally {
      setBusy(false);
    }
  };

  const move = (index: number, delta: -1 | 1) => {
    setItems((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = prev.slice();
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved!);
      return next;
    });
  };

  const remove = (id: number) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) revokeImage(target.loaded);
      return prev.filter((item) => item.id !== id);
    });
  };

  return (
    <ToolLayout
      toolId="image-stitch"
      title="长图与多图拼接"
      description="竖向长图与横向全景拼接，自定义对齐、间距与背景，1:1 高清导出"
      runtime="local"
      category="image"
      icon="Layers"
      headerActions={
        items.length > 0 ? (
          <>
            <Button size="sm" icon={<Download size={14} />} onClick={exportSingle} disabled={busy}>
              导出 PNG
            </Button>
            <Button size="sm" variant="primary" icon={<Download size={14} />} onClick={exportZip} disabled={busy}>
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
          <Button icon={<ImagePlus size={15} />} onClick={openFileDialog} disabled={busy}>
            选择图片 / 拖放 / Ctrl+V
          </Button>
        </PanelSection>

        <PanelSection title="拼接方向">
          <FluidSegmented
            layoutId="stitch-direction"
            ariaLabel="拼接方向"
            options={[
              { value: 'vertical', label: '竖向长图' },
              { value: 'horizontal', label: '横向全景' },
            ]}
            value={direction}
            onChange={setDirection}
          />
        </PanelSection>

        <PanelSection title="对齐与画布">
          <FluidSegmented
            layoutId="stitch-align"
            ariaLabel="尺寸对齐模式"
            options={[
              { value: 'uniform', label: direction === 'vertical' ? '统一宽度' : '统一高度' },
              { value: 'original', label: '原始尺寸' },
            ]}
            value={align}
            onChange={setAlign}
          />
          <FluidSegmented
            layoutId="stitch-alignment"
            ariaLabel="交叉轴对齐"
            options={[
              { value: 'start', label: '靠左/上' },
              { value: 'center', label: '居中' },
              { value: 'end', label: '靠右/下' },
            ]}
            value={alignment}
            onChange={setAlignment}
            compact
          />
          <Slider label="图片间距" min={0} max={80} value={gap} onChange={setGap} />
        </PanelSection>

        <PanelSection title="背景色">
          <FluidSegmented
            layoutId="stitch-background"
            ariaLabel="背景色"
            options={[
              { value: 'transparent', label: '透明' },
              { value: 'white', label: '纯白' },
              { value: 'black', label: '纯黑' },
            ]}
            value={background}
            onChange={setBackground}
            compact
          />
        </PanelSection>
      </div>

      <div className="flex flex-col gap-5">
        {items.length === 0 ? (
          <div className="surface-card flex min-h-80 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong p-8 text-center">
            <ImagePlus size={30} strokeWidth={1.5} className="text-ink-faint" />
            <p className="mt-4 text-[13px] font-medium text-ink">拖入多张图片开始拼接</p>
            <p className="mt-1 font-mono text-[11px] text-ink-faint">支持 Ctrl / ⌘ + V 粘贴 · 全程离线</p>
          </div>
        ) : (
          <>
            <div className="darkroom-canvas flex min-h-72 items-center justify-center overflow-auto rounded-[var(--radius-card)] border border-line p-5">
              <canvas ref={previewRef} className="max-w-full shadow-[var(--shadow-panel)]" />
            </div>
            <div className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-[13px] font-semibold text-ink">图片顺序</h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  输出 {layout.width}×{layout.height} px · {formatBytes(items.reduce((sum, item) => sum + item.loaded.file.size, 0))}
                </span>
              </div>
              <div className="flex flex-col gap-2">
                {items.map((item, index) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-[var(--radius-control)] border border-line bg-elevated p-2"
                  >
                    <span className="w-5 text-center font-mono text-[11px] tabular-nums text-ink-faint">
                      {index + 1}
                    </span>
                    <img src={item.loaded.url} alt="" className="h-11 w-11 shrink-0 rounded-[6px] object-cover" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[12px] font-medium text-ink">{item.loaded.file.name}</span>
                      <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                        {item.loaded.width}×{item.loaded.height}
                      </span>
                    </span>
                    <Button size="sm" variant="ghost" icon={<ArrowUp size={14} />} onClick={() => move(index, -1)} disabled={index === 0} aria-label="上移" />
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={<ArrowDown size={14} />}
                      onClick={() => move(index, 1)}
                      disabled={index === items.length - 1}
                      aria-label="下移"
                    />
                    <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => remove(item.id)} aria-label="删除" />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </ToolLayout>
  );
}

function loadImageFromUrlSafe(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片解码失败'));
    img.src = url;
  });
}
