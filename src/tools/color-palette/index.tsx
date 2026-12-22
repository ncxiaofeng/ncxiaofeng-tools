import { Check, Copy, ImagePlus, Pipette, Search, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { DropOverlay } from '../../shared/components/DropOverlay';
import { PanelSection } from '../../shared/components/PanelSection';
import { useClipboardPaste } from '../../shared/hooks/useClipboardPaste';
import { useFileDrop } from '../../shared/hooks/useFileDrop';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Switch } from '../../shared/ui/Switch';
import { copyText } from '../../shared/utils/clipboard';
import { IMAGE_ACCEPT, loadImage, revokeImage, type LoadedImage } from '../../shared/utils/image';
import {
  extractDominantColors,
  formatHsl,
  formatOklch,
  hexToHsl,
  hexToOklch,
  parseHex,
  rgbToHex,
  type ColorFamily,
  type RGB,
} from './engine/colors';
import { TRADITIONAL_COLORS } from './engine/traditionalColors';
import { searchTraditionalColors } from './engine/colors';

type Mode = 'image' | 'library';
type OriginFilter = 'all' | 'cn' | 'jp';
const FAMILIES: readonly (ColorFamily | '全部')[] = ['全部', '红', '橙黄', '绿', '青蓝', '紫', '黑白灰'];

export default function ColorPalette() {
  const [mode, setMode] = useState<Mode>('image');
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [picked, setPicked] = useState<string>('#FF461F');
  const [palette, setPalette] = useState<string[]>([]);
  const [hoverSample, setHoverSample] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [origin, setOrigin] = useState<OriginFilter>('all');
  const [family, setFamily] = useState<ColorFamily | '全部'>('全部');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<LoadedImage | null>(null);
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
      setMode('image');
    } catch {
      // 忽略无法解码的文件
    }
  }, []);

  const { isDragging, handleFiles, openFileDialog, inputRef } = useFileDrop({
    onFiles: addFiles,
    accept: IMAGE_ACCEPT,
    disabled: false,
  });
  useClipboardPaste({ onFiles: addFiles, accept: IMAGE_ACCEPT, multiple: false });

  useEffect(() => () => revokeImage(imageRef.current), []);

  // 将图片绘制到限定尺寸的采样画布，并提取 6 色主调色板
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !image) return;
    const scale = Math.min(1, 720 / image.width, 720 / image.height);
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return;
    const img = new Image();
    img.onload = () => {
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      try {
        const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
        const colors = extractDominantColors(data, 6, 2);
        setPalette(colors);
        if (colors[0]) setPicked(colors[0]);
      } catch {
        setPalette([]);
      }
    };
    img.src = image.url;
  }, [image]);

  const sampleAt = useCallback((event: MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d', { willReadFrequently: true });
    if (!canvas || !context) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * canvas.height);
    if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return;
    const [r, g, b] = context.getImageData(x, y, 1, 1).data;
    setPicked(rgbToHex({ r: r!, g: g!, b: b! }));
  }, []);

  const copy = async (value: string) => {
    const ok = await copyText(value);
    if (ok) {
      setCopied(value);
      window.setTimeout(() => setCopied((prev) => (prev === value ? null : prev)), 1400);
    }
  };

  const formats = useMemo(() => {
    const rgb: RGB | null = parseHex(picked);
    const hsl = hexToHsl(picked);
    const oklch = hexToOklch(picked);
    return [
      { label: 'HEX', value: picked },
      { label: 'RGB', value: rgb ? `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})` : '—' },
      { label: 'HSL', value: hsl ? formatHsl(hsl) : '—' },
      { label: 'OKLCH', value: oklch ? formatOklch(oklch) : '—' },
    ];
  }, [picked]);

  const library = useMemo(
    () => searchTraditionalColors(TRADITIONAL_COLORS, query, { family, origin }),
    [query, family, origin],
  );

  return (
    <ToolLayout
      toolId="color-palette"
      title="图片取色与中日传统色库"
      description="精准吸色、6 色主调提取与 64 种精选传统色离线色卡"
      runtime="local"
      category="image"
      icon="Palette"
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
        <PanelSection title="工作模式">
          <FluidSegmented
            layoutId="color-mode"
            ariaLabel="取色模式"
            options={[
              { value: 'image', label: '图片吸色' },
              { value: 'library', label: '传统色库' },
            ]}
            value={mode}
            onChange={setMode}
          />
        </PanelSection>

        {mode === 'image' ? (
          <>
            <PanelSection title="图片来源" hint={image ? `${image.width}×${image.height}` : '单张'}>
              <Button icon={<ImagePlus size={15} />} onClick={openFileDialog}>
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
                      setPalette([]);
                    }}
                    className="text-ink-faint transition-natural hover:text-accent"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </PanelSection>

            <PanelSection title="当前颜色">
              <div className="flex items-center gap-3">
                <span
                  className="h-12 w-12 shrink-0 rounded-[var(--radius-control)] border border-line-strong shadow-[var(--rim-light)]"
                  style={{ backgroundColor: picked }}
                />
                <span className="font-mono text-[15px] font-semibold tabular-nums text-ink">{picked}</span>
              </div>
              <div className="flex flex-col gap-1.5">
                {formats.map(({ label, value }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => copy(value)}
                    className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-1.5 text-left transition-natural hover:border-line-strong"
                  >
                    <span className="font-mono text-[11px] text-ink-faint">{label}</span>
                    <span className="truncate font-mono text-[12px] tabular-nums text-ink">{value}</span>
                    {copied === value ? (
                      <Check size={13} className="shrink-0 text-accent" />
                    ) : (
                      <Copy size={13} className="shrink-0 text-ink-faint" />
                    )}
                  </button>
                ))}
              </div>
            </PanelSection>

            <PanelSection title="主调色板" hint="6 色">
              {palette.length > 0 ? (
                <div className="grid grid-cols-6 gap-1.5">
                  {palette.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      title={hex}
                      aria-label={`选择主色 ${hex}`}
                      onClick={() => setPicked(hex)}
                      className={`h-9 rounded-[var(--radius-control)] border transition-natural ${
                        picked === hex ? 'border-accent ring-1 ring-accent' : 'border-line-strong'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              ) : (
                <p className="text-[12px] text-ink-faint">上传图片后自动提取 6 色主调。</p>
              )}
            </PanelSection>
          </>
        ) : (
          <>
            <PanelSection title="搜索色卡" hint={`${library.length} 色`}>
              <label className="relative block">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索名称、拼音 / 假名、HEX"
                  className="h-9 w-full rounded-[var(--radius-control)] border border-line bg-elevated pl-8 pr-3 text-[12px] text-ink placeholder:text-ink-faint"
                />
              </label>
              <FluidSegmented
                layoutId="color-origin"
                ariaLabel="色系来源"
                options={[
                  { value: 'all', label: '全部' },
                  { value: 'cn', label: '中国传统色' },
                  { value: 'jp', label: '日本传统色' },
                ]}
                value={origin}
                onChange={setOrigin}
                compact
              />
              <div className="flex flex-wrap gap-1.5">
                {FAMILIES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setFamily(item)}
                    className={`rounded-[var(--radius-pill)] border px-2.5 py-1 text-[12px] transition-natural ${
                      family === item
                        ? 'border-accent bg-accent-soft text-ink'
                        : 'border-line bg-elevated text-ink-soft hover:border-line-strong'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </PanelSection>
            <PanelSection title="选中颜色">
              <div className="flex items-center gap-3">
                <span
                  className="h-10 w-10 rounded-[var(--radius-control)] border border-line-strong"
                  style={{ backgroundColor: picked }}
                />
                <span className="font-mono text-[13px] tabular-nums text-ink">{picked}</span>
                <Button size="sm" icon={<Copy size={13} />} onClick={() => copy(picked)} className="ml-auto">
                  复制
                </Button>
              </div>
            </PanelSection>
          </>
        )}
      </div>

      <div className="flex flex-col gap-5">
        {mode === 'image' ? (
          <>
            <div className="darkroom-canvas flex min-h-72 items-center justify-center overflow-hidden rounded-[var(--radius-card)] border border-line p-5">
              {image ? (
                <canvas
                  ref={canvasRef}
                  onClick={sampleAt}
                  onMouseMove={hoverSample ? sampleAt : undefined}
                  className="max-h-[62vh] max-w-full cursor-crosshair rounded-[6px] shadow-[var(--shadow-panel)]"
                />
              ) : (
                <div className="flex flex-col items-center text-center">
                  <Pipette size={30} strokeWidth={1.5} className="text-ink-faint" />
                  <p className="mt-4 text-[13px] font-medium text-ink">拖入图片，点击任意位置精准吸色</p>
                  <p className="mt-1 font-mono text-[11px] text-ink-faint">支持 Ctrl / ⌘ + V 粘贴 · 全程离线</p>
                </div>
              )}
            </div>
            {image && (
              <div className="surface-card flex items-center justify-between rounded-[var(--radius-card)] p-4">
                <span className="text-[12px] text-ink-soft">悬停实时吸色</span>
                <Switch checked={hoverSample} onChange={setHoverSample} ariaLabel="悬停实时吸色" />
              </div>
            )}
          </>
        ) : (
          <div className="surface-card rounded-[var(--radius-card)] p-4">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="text-[13px] font-semibold text-ink">离线传统色卡</h2>
              <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                {library.length} / {TRADITIONAL_COLORS.length} 色 · 点击复制 HEX
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
              {library.map((color) => (
                <button
                  key={`${color.origin}-${color.name}`}
                  type="button"
                  onClick={() => {
                    setPicked(color.hex);
                    copy(color.hex);
                  }}
                  className="group overflow-hidden rounded-[var(--radius-control)] border border-line bg-elevated text-left transition-natural hover:border-line-strong"
                >
                  <span
                    className="flex h-16 items-end justify-end p-2"
                    style={{ backgroundColor: color.hex }}
                  >
                    {copied === color.hex ? (
                      <Check size={14} className="text-white drop-shadow" />
                    ) : (
                      <Copy size={13} className="text-white/70 opacity-0 transition-natural group-hover:opacity-100" />
                    )}
                  </span>
                  <span className="block px-2.5 py-2">
                    <span className="flex items-baseline justify-between gap-1">
                      <span className="truncate text-[12px] font-medium text-ink">{color.name}</span>
                      <span className="font-mono text-[10px] text-ink-faint">
                        {color.origin === 'cn' ? '中' : '日'}
                      </span>
                    </span>
                    <span className="block truncate text-[11px] text-ink-faint">{color.reading}</span>
                    <span className="mt-0.5 block font-mono text-[11px] tabular-nums text-ink-soft">{color.hex}</span>
                  </span>
                </button>
              ))}
            </div>
            {library.length === 0 && (
              <p className="py-10 text-center text-[12px] text-ink-faint">没有匹配的传统色，试试其他关键词。</p>
            )}
          </div>
        )}
      </div>
    </ToolLayout>
  );
}
