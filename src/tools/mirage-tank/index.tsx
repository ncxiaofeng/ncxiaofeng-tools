import { Download, ImagePlus, Layers, ShieldCheck } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DropOverlay } from '../../shared/components/DropOverlay';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { useClipboardPaste } from '../../shared/hooks/useClipboardPaste';
import { useFileDrop } from '../../shared/hooks/useFileDrop';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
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
  DEFAULT_MIRAGE_OPTIONS,
  composeMirage,
  compositeMirageOnBackground,
  summarizeMirageAlpha,
  type MirageOptions,
  type PreviewBackground,
} from './engine/mirage';

type Slot = 'top' | 'bottom';

const PREVIEW_EDGE = 900;

interface ComposedPreview {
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

/** 把表图与里图缩放到相同分辨率并读取像素，供纯函数引擎合成。 */
async function readPixelsAt(
  image: LoadedImage,
  width: number,
  height: number,
  background: PreviewBackground,
): Promise<Uint8ClampedArray> {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas 不可用');
  const decoded = await loadImageFromUrl(image.url);
  // 透明区域按语义底色合成：表图按白底、里图按黑底，避免透明像素被误当成黑色。
  context.fillStyle = background === 'white' ? '#FFFFFF' : '#000000';
  context.fillRect(0, 0, width, height);
  context.drawImage(decoded, 0, 0, width, height);
  return context.getImageData(0, 0, width, height).data;
}

async function composeFromImages(
  top: LoadedImage,
  bottom: LoadedImage,
  width: number,
  height: number,
  options: MirageOptions,
): Promise<Uint8ClampedArray> {
  const [topPixels, bottomPixels] = await Promise.all([
    readPixelsAt(top, width, height, 'white'),
    readPixelsAt(bottom, width, height, 'black'),
  ]);
  return composeMirage(topPixels, bottomPixels, width, height, options);
}

function SlotCard({
  slot,
  image,
  active,
  onPick,
  onClear,
}: {
  slot: Slot;
  image: LoadedImage | null;
  active: boolean;
  onPick: () => void;
  onClear: () => void;
}) {
  const isTop = slot === 'top';
  return (
    <div
      className={`rounded-[var(--radius-control)] border p-3 transition-natural ${
        active ? 'border-accent/50 bg-accent-soft' : 'border-line bg-elevated'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="text-[12px] font-medium text-ink">{isTop ? '表图（白底可见）' : '里图（黑底可见）'}</p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-ink-faint">
            {image ? `${image.width} × ${image.height}` : '未选择'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button size="sm" icon={<ImagePlus size={14} />} onClick={onPick}>
            {image ? '更换' : '选择'}
          </Button>
          {image && (
            <Button size="sm" variant="ghost" onClick={onClear} aria-label={`清空${isTop ? '表图' : '里图'}`}>
              清空
            </Button>
          )}
        </div>
      </div>
      {image ? (
        <div className="mt-3 flex items-center gap-3">
          <img
            src={image.url}
            alt={isTop ? '表图缩略图' : '里图缩略图'}
            className="h-14 w-14 shrink-0 rounded-[6px] border border-line object-cover"
          />
          <p className="min-w-0 flex-1 truncate text-[11px] text-ink-faint" title={image.file.name}>
            {image.file.name}
          </p>
        </div>
      ) : (
        <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
          {isTop ? '白底时显示的画面，建议使用高亮、清晰的原图。' : '黑底时显示的画面，建议使用暗调、清晰的里图。'}
        </p>
      )}
    </div>
  );
}

/** WP-5：幻影坦克生成器 —— 一张图，白底看表图，黑底看里图。 */
export default function MirageTank() {
  const [topImage, setTopImage] = useState<LoadedImage | null>(null);
  const [bottomImage, setBottomImage] = useState<LoadedImage | null>(null);
  const [activeSlot, setActiveSlot] = useState<Slot>('top');
  const [background, setBackground] = useState<PreviewBackground>('white');
  const [topMin, setTopMin] = useState(DEFAULT_MIRAGE_OPTIONS.topMin);
  const [bottomMax, setBottomMax] = useState(DEFAULT_MIRAGE_OPTIONS.bottomMax);
  const [composed, setComposed] = useState<ComposedPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const topInputRef = useRef<HTMLInputElement>(null);
  const bottomInputRef = useRef<HTMLInputElement>(null);
  const topRef = useRef<LoadedImage | null>(null);
  const bottomRef = useRef<LoadedImage | null>(null);
  topRef.current = topImage;
  bottomRef.current = bottomImage;

  useEffect(
    () => () => {
      revokeImage(topRef.current);
      revokeImage(bottomRef.current);
    },
    [],
  );

  const assignFile = useCallback(async (slot: Slot, file: File) => {
    try {
      const loaded = await loadImage(file);
      if (slot === 'top') {
        setTopImage((previous) => {
          revokeImage(previous);
          return loaded;
        });
      } else {
        setBottomImage((previous) => {
          revokeImage(previous);
          return loaded;
        });
      }
      setActiveSlot(slot);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '图片读取失败');
    }
  }, []);

  const incoming = useCallback(
    async (files: File[]) => {
      const candidates = files.filter((file) => file.type.startsWith('image/'));
      if (candidates.length === 0) return;

      if (candidates.length >= 2) {
        await assignFile('top', candidates[0]!);
        await assignFile('bottom', candidates[1]!);
        return;
      }

      const file = candidates[0]!;
      if (!topRef.current) {
        await assignFile('top', file);
      } else if (!bottomRef.current) {
        await assignFile('bottom', file);
      } else {
        await assignFile(activeSlot, file);
      }
    },
    [activeSlot, assignFile],
  );

  const { isDragging } = useFileDrop({
    onFiles: incoming,
    accept: IMAGE_ACCEPT,
    multiple: true,
  });
  useClipboardPaste({ onFiles: incoming, accept: IMAGE_ACCEPT, multiple: true });

  // 仅在参数/图片变化时重新合成预览；预览分辨率有上限以保证流畅。
  useEffect(() => {
    if (!topImage || !bottomImage) {
      setComposed(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const scale = Math.min(1, PREVIEW_EDGE / Math.max(bottomImage.width, bottomImage.height));
        const width = Math.max(1, Math.round(bottomImage.width * scale));
        const height = Math.max(1, Math.round(bottomImage.height * scale));
        const pixels = await composeFromImages(topImage, bottomImage, width, height, { topMin, bottomMax });
        if (!cancelled) {
          setComposed({ width, height, pixels });
          setError(null);
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : '预览合成失败');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [topImage, bottomImage, topMin, bottomMax]);

  // 将合成结果显示在所选纯白/纯黑背景上（仅预览，不影响导出的透明 PNG）。
  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !composed) return;
    canvas.width = composed.width;
    canvas.height = composed.height;
    const context = canvas.getContext('2d');
    if (!context) return;
    const preview = compositeMirageOnBackground(composed.pixels, background);
    context.putImageData(new ImageData(new Uint8ClampedArray(preview), composed.width, composed.height), 0, 0);
  }, [composed, background]);

  const exportPng = async () => {
    if (!topImage || !bottomImage) return;
    setBusy(true);
    setError(null);
    try {
      const width = bottomImage.width;
      const height = bottomImage.height;
      const pixels = await composeFromImages(topImage, bottomImage, width, height, { topMin, bottomMax });
      const canvas = createCanvas(width, height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas 不可用');
      context.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
      const blob = await canvasToBlob(canvas, 'image/png');
      downloadBlob(blob, `mirage-${width}x${height}.png`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '导出失败');
    } finally {
      setBusy(false);
    }
  };

  const handleTopMin = (value: number) => {
    setTopMin(value);
    if (bottomMax > value) setBottomMax(value);
  };

  const handleBottomMax = (value: number) => {
    setBottomMax(value);
    if (topMin < value) setTopMin(value);
  };

  const stats = composed ? summarizeMirageAlpha(composed.pixels) : null;
  const totalPixels = composed ? composed.width * composed.height : 0;

  return (
    <ToolLayout
      toolId="mirage-tank"
      title="幻影坦克生成器"
      description="表图白底可见、里图黑底可见，纯客户端生成无损透明 PNG"
      runtime="local"
      category="image"
      icon="Layers"
      headerActions={
        <Button
          size="sm"
          variant="primary"
          icon={<Download size={14} />}
          disabled={!topImage || !bottomImage || busy}
          onClick={exportPng}
        >
          {busy ? '导出中…' : '导出无损 PNG'}
        </Button>
      }
    >
      <input
        ref={topInputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void assignFile('top', file);
          event.target.value = '';
        }}
      />
      <input
        ref={bottomInputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void assignFile('bottom', file);
          event.target.value = '';
        }}
      />
      <DropOverlay isDragging={isDragging} />

      <div className="flex flex-col gap-5">
        <PanelSection title="输入图片" hint="表图 + 里图">
          <SlotCard
            slot="top"
            image={topImage}
            active={activeSlot === 'top'}
            onPick={() => {
              setActiveSlot('top');
              topInputRef.current?.click();
            }}
            onClear={() => {
              setTopImage((previous) => {
                revokeImage(previous);
                return null;
              });
              setActiveSlot('top');
            }}
          />
          <SlotCard
            slot="bottom"
            image={bottomImage}
            active={activeSlot === 'bottom'}
            onPick={() => {
              setActiveSlot('bottom');
              bottomInputRef.current?.click();
            }}
            onClear={() => {
              setBottomImage((previous) => {
                revokeImage(previous);
                return null;
              });
              setActiveSlot('bottom');
            }}
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">
            也可直接拖放或 Ctrl / ⌘ + V 粘贴：一次两张时依次填入表图、里图；只有一张时填入空槽位。
          </p>
        </PanelSection>

        <PanelSection title="亮度区间" hint="无截断映射">
          <Slider label="表图下限 topMin" min={128} max={255} step={1} value={topMin} onChange={handleTopMin} />
          <Slider
            label="里图上限 bottomMax"
            min={0}
            max={255}
            step={1}
            value={Math.min(bottomMax, topMin)}
            onChange={handleBottomMax}
          />
          <p className="font-mono text-[11px] tabular-nums text-ink-faint">
            L_top ∈ [{topMin}, 255] · L_bottom ∈ [0, {Math.min(bottomMax, topMin)}]
          </p>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            约束 topMin ≥ bottomMax，保证每个像素 L_top ≥ L_bottom、alpha 不越界且不损失灰阶；调整时会自动夹取另一侧。
          </p>
        </PanelSection>

        <PanelSection title="预览底色" hint="不影响导出">
          <FluidSegmented
            layoutId="mirage-background"
            ariaLabel="预览底色"
            options={[
              { value: 'white', label: '纯白底 · 看表图' },
              { value: 'black', label: '纯黑底 · 看里图' },
            ]}
            value={background}
            onChange={setBackground}
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">
            导出的 PNG 保留透明通道：发送到聊天软件后，白底显示表图、黑底显示里图。
          </p>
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
        {!topImage || !bottomImage || !composed ? (
          <div className="surface-card flex min-h-80 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong p-8 text-center">
            <Layers size={34} strokeWidth={1.4} className="text-ink-faint" />
            <p className="mt-4 text-[13px] font-medium text-ink">
              {!topImage || !bottomImage ? '上传表图与里图，开始合成' : '正在本地合成…'}
            </p>
            <p className="mt-1 max-w-md font-mono text-[11px] leading-relaxed text-ink-faint">
              白底显示表图 · 黑底显示里图 · 透明 PNG 无损导出 · 全程离线
            </p>
          </div>
        ) : (
          <>
            <div className="surface-card rounded-[var(--radius-card)] p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-[13px] font-semibold text-ink">
                  实时预览 · {background === 'white' ? '白底' : '黑底'}
                </h2>
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  {bottomImage.width} × {bottomImage.height} · 以里图尺寸为准
                </span>
              </div>
              <div
                className={`flex min-h-56 items-center justify-center overflow-auto rounded-[var(--radius-control)] border border-line p-4 ${
                  background === 'white' ? 'bg-white' : 'darkroom-canvas'
                }`}
              >
                <canvas
                  ref={previewRef}
                  aria-label="幻影坦克预览"
                  className="block max-h-[68vh] max-w-full rounded-[6px] shadow-[var(--shadow-panel)]"
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums text-ink-faint">
                <span>透明像素 {stats?.transparent ?? 0} / {totalPixels}</span>
                <span>alpha {(stats?.minAlpha ?? 0)}–{(stats?.maxAlpha ?? 0)}</span>
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck size={12} strokeWidth={1.8} />
                  导出为原尺寸透明 PNG
                </span>
              </div>
            </div>

            <div className="surface-card rounded-[var(--radius-card)] p-4">
              <h2 className="text-[13px] font-semibold text-ink">合成说明</h2>
              <div className="mt-3 flex flex-col gap-2 text-[12px] leading-relaxed text-ink-soft">
                <p>
                  使用无截断亮度映射：表图映射到 [{topMin}, 255]，里图映射到 [0, {Math.min(bottomMax, topMin)}]，
                  每像素计算 alpha = clamp(255 − L_top + L_bottom, 0, 255) 与灰度，白底合成约等于表图、黑底合成约等于里图。
                </p>
                <p>
                  表图会被缩放至里图尺寸（{bottomImage.width} × {bottomImage.height}）；建议两张图使用相近构图与内容，
                  透明区域会分别合成到白底 / 黑底。请在导出前分别切换两种底色检查效果。
                </p>
              </div>
            </div>
          </>
        )}
      </div>
    </ToolLayout>
  );
}
