import { Check, Copy, Download, ImagePlus, Type, WholeWord } from 'lucide-react';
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
import { copyText } from '../../shared/utils/clipboard';
import {
  IMAGE_ACCEPT,
  canvasToBlob,
  downloadBlob,
  loadImage,
  revokeImage,
  type LoadedImage,
} from '../../shared/utils/image';
import {
  ASCII_CHARSETS,
  DEFAULT_ASCII_CHARSET,
  imageToAscii,
  wrapText,
  type AsciiArt,
} from './engine/textImage';

type Mode = 'ascii' | 'card';
type CardTheme = 'dark' | 'light' | 'film';

const SAMPLE_EDGE = 800;
const CARD_WIDTH = 1080;
const CARD_FONT_STACK =
  '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif';
const MONO_FONT_STACK = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

interface CardThemeColors {
  background: string;
  text: string;
  muted: string;
  accent: string;
  line: string;
}

const CARD_THEMES: Record<CardTheme, CardThemeColors> = {
  dark: {
    background: '#0B0D11',
    text: '#F3F4F6',
    muted: '#9AA2B1',
    accent: '#E5483B',
    line: 'rgba(255, 255, 255, 0.16)',
  },
  light: {
    background: '#FAFAF9',
    text: '#111318',
    muted: '#8C92A0',
    accent: '#D93829',
    line: 'rgba(17, 19, 24, 0.12)',
  },
  film: {
    background: '#F2E8D5',
    text: '#3B2F26',
    muted: '#8A745F',
    accent: '#B4653A',
    line: 'rgba(59, 47, 38, 0.18)',
  },
};

const CARD_THEME_OPTIONS: { value: CardTheme; label: string }[] = [
  { value: 'dark', label: '暗房黑' },
  { value: 'light', label: '瑞士白' },
  { value: 'film', label: '胶片米白' },
];

const DEFAULT_CARD_TEXT = `把复杂的事，讲成一句干净的话。

长文也可以被折叠成一张分享卡片：自动换行、保留节奏，让每一个字都落在合适的位置。`;

interface SampledImage {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
}

interface CardRenderOptions {
  theme: CardTheme;
  fontSize: number;
  padding: number;
}

interface CardMetrics {
  width: number;
  height: number;
  lineCount: number;
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('图片解码失败'));
    image.src = url;
  });
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 绘制长文分享卡片；返回画布尺寸与行数。纯 UI 绘制，换行算法来自 engine。 */
function drawCard(
  canvas: HTMLCanvasElement,
  text: string,
  options: CardRenderOptions,
): CardMetrics {
  const colors = CARD_THEMES[options.theme];
  const padding = clamp(Math.round(options.padding), 16, 220);
  const fontSize = clamp(Math.round(options.fontSize), 12, 96);

  const measureCanvas = document.createElement('canvas');
  const measureContext = measureCanvas.getContext('2d');
  if (!measureContext) throw new Error('Canvas 不可用');
  const bodyFont = `500 ${fontSize}px ${CARD_FONT_STACK}`;
  measureContext.font = bodyFont;

  const maxWidth = CARD_WIDTH - padding * 2;
  if (maxWidth < 80) throw new Error('留白过大，请减小留白后重试');
  const lines = wrapText(text, maxWidth, (value) => measureContext.measureText(value).width);

  const lineHeight = Math.round(fontSize * 1.65);
  const headerHeight = 30;
  const headerGap = Math.max(24, Math.round(fontSize * 0.8));
  const footerGap = Math.max(28, Math.round(fontSize * 0.9));
  const footerHeight = 44;
  const bodyHeight = Math.max(220, lines.length * lineHeight);
  const height = Math.round(
    padding * 2 + headerHeight + headerGap + bodyHeight + footerGap + footerHeight,
  );

  if (height > 16384 || CARD_WIDTH * height > 32_000_000) {
    throw new Error('文本过长，当前字号下卡片超出浏览器画布上限，请精简文本或减小字号');
  }

  canvas.width = CARD_WIDTH;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 不可用');

  context.fillStyle = colors.background;
  context.fillRect(0, 0, CARD_WIDTH, height);

  context.fillStyle = colors.accent;
  context.fillRect(padding, padding + 3, 22, 3);

  context.textBaseline = 'top';
  context.textAlign = 'left';
  context.fillStyle = colors.muted;
  context.font = `600 15px ui-sans-serif, system-ui, ${CARD_FONT_STACK}`;
  context.fillText('FENGTOOLS · 小枫工具箱', padding + 34, padding - 4);

  const bodyTop = padding + headerHeight + headerGap;
  context.font = bodyFont;
  context.fillStyle = colors.text;
  lines.forEach((line, index) => {
    if (line) context.fillText(line, padding, bodyTop + index * lineHeight);
  });

  const footerTop = bodyTop + bodyHeight + footerGap;
  context.fillStyle = colors.line;
  context.fillRect(padding, footerTop, CARD_WIDTH - padding * 2, 1);
  context.fillStyle = colors.muted;
  context.font = `500 14px ui-sans-serif, system-ui, ${CARD_FONT_STACK}`;
  context.textAlign = 'left';
  context.fillText('长文分享卡片', padding, footerTop + 18);
  context.textAlign = 'right';
  context.fillText('FENGTOOLS', CARD_WIDTH - padding, footerTop + 18);

  return { width: CARD_WIDTH, height, lineCount: lines.length };
}

/** 将 ASCII 字符画绘制为深色高对比 PNG。 */
function drawAsciiCanvas(art: AsciiArt): HTMLCanvasElement {
  const padding = 36;
  const canvas = document.createElement('canvas');
  let fontSize = 16;
  let charWidth = 10;
  let lineHeight = 17;
  let width = 1;
  let height = 1;

  const measureCanvas = document.createElement('canvas');
  const measureContext = measureCanvas.getContext('2d');
  if (!measureContext) throw new Error('Canvas 不可用');

  const measure = () => {
    measureContext.font = `${fontSize}px ${MONO_FONT_STACK}`;
    charWidth = measureContext.measureText('M').width || fontSize * 0.6;
    lineHeight = Math.max(1, Math.round(fontSize * 1.05));
    width = Math.ceil(art.columns * charWidth + padding * 2);
    height = Math.ceil(art.rows * lineHeight + padding * 2 + 28);
  };

  measure();
  while (width > 16000 || height > 16000 || width * height > 32_000_000) {
    if (fontSize <= 5) throw new Error('字符画尺寸过大，请减少列数后重试');
    fontSize = Math.max(5, Math.floor(fontSize * 0.85));
    measure();
  }

  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 不可用');

  context.fillStyle = '#0B0D11';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#F3F4F6';
  context.font = `${fontSize}px ${MONO_FONT_STACK}`;
  context.textBaseline = 'top';
  context.textAlign = 'left';
  art.lines.forEach((line, index) => {
    context.fillText(line, padding, padding + index * lineHeight);
  });

  context.fillStyle = 'rgba(243, 244, 246, 0.5)';
  context.font = `12px ui-sans-serif, system-ui, "Microsoft YaHei", sans-serif`;
  context.fillText(
    `FENGTOOLS · 字符画 ${art.columns} × ${art.rows}`,
    padding,
    height - padding - 4,
  );

  return canvas;
}

/** WP-5：字符画与长文分享图 —— 双模式零上传生成器。 */
export default function TextImageTool() {
  const [mode, setMode] = useState<Mode>('ascii');
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [sampled, setSampled] = useState<SampledImage | null>(null);
  const [columns, setColumns] = useState(100);
  const [charsetId, setCharsetId] = useState(ASCII_CHARSETS[0]!.id);
  const [invert, setInvert] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [cardText, setCardText] = useState(DEFAULT_CARD_TEXT);
  const [cardTheme, setCardTheme] = useState<CardTheme>('dark');
  const [cardFontSize, setCardFontSize] = useState(34);
  const [cardPadding, setCardPadding] = useState(72);
  const [cardMetrics, setCardMetrics] = useState<CardMetrics | null>(null);

  const imageRef = useRef<LoadedImage | null>(null);
  const cardCanvasRef = useRef<HTMLCanvasElement>(null);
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
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '图片读取失败');
    }
  }, []);

  const { isDragging, handleFiles, openFileDialog, inputRef } = useFileDrop({
    onFiles: addFiles,
    accept: IMAGE_ACCEPT,
    multiple: false,
    disabled: mode !== 'ascii',
  });
  useClipboardPaste({
    onFiles: addFiles,
    accept: IMAGE_ACCEPT,
    multiple: false,
    disabled: mode !== 'ascii',
  });

  // 解码一次有上限的像素数据，列宽/字符集/反色变化时由 engine 重新映射。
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
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) throw new Error('Canvas 不可用');
        const decoded = await loadImageFromUrl(image.url);
        if (cancelled) return;
        context.drawImage(decoded, 0, 0, width, height);
        setSampled({ width, height, pixels: context.getImageData(0, 0, width, height).data });
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : '图片分析失败');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [image]);

  const charset = useMemo(
    () => ASCII_CHARSETS.find((preset) => preset.id === charsetId)?.charset ?? DEFAULT_ASCII_CHARSET,
    [charsetId],
  );

  const ascii = useMemo(
    () =>
      sampled
        ? imageToAscii(sampled.pixels, sampled.width, sampled.height, {
            columns,
            charset,
            invert,
            rowScale: 0.5,
          })
        : null,
    [sampled, columns, charset, invert],
  );

  // 实时绘制分享卡片预览。
  useEffect(() => {
    if (mode !== 'card') return;
    if (!cardText.trim()) {
      setCardMetrics(null);
      return;
    }
    const canvas = cardCanvasRef.current;
    if (!canvas) return;
    try {
      const metrics = drawCard(canvas, cardText, {
        theme: cardTheme,
        fontSize: cardFontSize,
        padding: cardPadding,
      });
      setCardMetrics(metrics);
      setError(null);
    } catch (cause) {
      setCardMetrics(null);
      setError(cause instanceof Error ? cause.message : '卡片渲染失败');
    }
  }, [mode, cardText, cardTheme, cardFontSize, cardPadding]);

  const copyAscii = async () => {
    if (!ascii) return;
    const ok = await copyText(ascii.text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    }
  };

  const exportCurrent = async () => {
    setBusy(true);
    setError(null);
    try {
      if (mode === 'ascii') {
        if (!ascii) return;
        const canvas = drawAsciiCanvas(ascii);
        const blob = await canvasToBlob(canvas, 'image/png');
        downloadBlob(blob, `ascii-art-${ascii.columns}x${ascii.rows}.png`);
      } else {
        if (!cardText.trim()) return;
        const canvas = document.createElement('canvas');
        drawCard(canvas, cardText, {
          theme: cardTheme,
          fontSize: cardFontSize,
          padding: cardPadding,
        });
        const blob = await canvasToBlob(canvas, 'image/png');
        downloadBlob(blob, `text-card-${cardTheme}.png`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '导出失败');
    } finally {
      setBusy(false);
    }
  };

  const exportDisabled = busy || (mode === 'ascii' ? !ascii : !cardText.trim());

  return (
    <ToolLayout
      toolId="text-image"
      title="字符画与长文分享图"
      description="图片转 ASCII 字符画，或把长文折成暗房黑 / 瑞士白 / 胶片米白分享卡片"
      runtime="local"
      category="image"
      icon="Type"
      headerActions={
        <>
          {mode === 'ascii' && (
            <Button
              size="sm"
              icon={copied ? <Check size={14} /> : <Copy size={14} />}
              onClick={copyAscii}
              disabled={!ascii}
            >
              {copied ? '已复制' : '复制文本'}
            </Button>
          )}
          <Button
            size="sm"
            variant="primary"
            icon={<Download size={14} />}
            disabled={exportDisabled}
            onClick={exportCurrent}
          >
            {busy ? '导出中…' : mode === 'ascii' ? '导出 PNG' : '导出卡片 PNG'}
          </Button>
        </>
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
        <PanelSection title="工作模式" hint="纯本地生成">
          <FluidSegmented
            layoutId="text-image-mode"
            ariaLabel="字符画与分享卡片模式"
            options={[
              { value: 'ascii', label: 'ASCII 字符画' },
              { value: 'card', label: '长文分享卡片' },
            ]}
            value={mode}
            onChange={(value) => {
              setMode(value);
              setError(null);
            }}
            compact
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">
            图片与文字都只在浏览器本地处理，不会上传到任何服务器。
          </p>
        </PanelSection>

        {mode === 'ascii' ? (
          <>
            <PanelSection title="图片" hint={image ? `${image.width} × ${image.height}` : '未选择'}>
              <Button icon={<ImagePlus size={15} />} onClick={openFileDialog}>
                {image ? '更换图片' : '选择图片 / 拖放 / Ctrl+V'}
              </Button>
              {image && (
                <p className="truncate font-mono text-[11px] text-ink-faint" title={image.file.name}>
                  {image.file.name}
                </p>
              )}
            </PanelSection>

            <PanelSection title="字符画参数" hint={ascii ? `${ascii.columns} × ${ascii.rows}` : undefined}>
              <Slider label="字符列数" min={24} max={200} step={1} value={columns} onChange={setColumns} />
              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] text-ink-soft">字符集（由亮到暗）</span>
                <FluidSegmented
                  layoutId="text-image-charset"
                  ariaLabel="字符画字符集"
                  options={ASCII_CHARSETS.map((preset) => ({ value: preset.id, label: preset.label }))}
                  value={charsetId}
                  onChange={setCharsetId}
                  compact
                />
              </div>
              <div className="flex items-center justify-between text-[12px] text-ink-soft">
                <span>反色（亮暗对调）</span>
                <Switch checked={invert} onChange={setInvert} ariaLabel="字符画反色" />
              </div>
              <p className="text-[11px] leading-relaxed text-ink-faint">
                每 2 行字符对应 1 行像素高度，避免画面被纵向拉长；采样时透明区域按白底处理。
              </p>
            </PanelSection>
          </>
        ) : (
          <>
            <PanelSection title="卡片主题" hint="1080px 宽">
              <FluidSegmented
                layoutId="text-image-card-theme"
                ariaLabel="分享卡片主题"
                options={CARD_THEME_OPTIONS}
                value={cardTheme}
                onChange={setCardTheme}
              />
            </PanelSection>

            <PanelSection title="排版" hint={cardMetrics ? `${cardMetrics.lineCount} 行` : undefined}>
              <Slider label="字号 (px)" min={20} max={64} step={1} value={cardFontSize} onChange={setCardFontSize} />
              <Slider label="留白 (px)" min={32} max={140} step={2} value={cardPadding} onChange={setCardPadding} />
              <p className="text-[11px] leading-relaxed text-ink-faint">
                卡片宽度固定 1080px，高度随文本行数自动增长；中文逐字换行，英文按单词换行，超长单词硬换行。
              </p>
            </PanelSection>
          </>
        )}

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
        {mode === 'ascii' ? (
          !image || !ascii ? (
            <div className="surface-card flex min-h-80 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong p-8 text-center">
              <WholeWord size={34} strokeWidth={1.4} className="text-ink-faint" />
              <p className="mt-4 text-[13px] font-medium text-ink">上传图片，生成 ASCII 字符画</p>
              <p className="mt-1 max-w-md font-mono text-[11px] leading-relaxed text-ink-faint">
                经典 / 色块 / 极简 / 柔和四套字符集 · 可调列数与反色 · 可复制文本或导出 PNG
              </p>
            </div>
          ) : (
            <PanelSection title="字符画预览" hint={`${ascii.columns} × ${ascii.rows} 字符`}>
              <div className="max-h-[65vh] overflow-auto rounded-[var(--radius-control)] border border-line bg-[var(--frame-black)] p-4">
                <pre
                  aria-label="ASCII 字符画预览"
                  className="m-0 font-mono text-[11px] leading-[1.05] text-[var(--frame-ink)]"
                >
                  {ascii.text}
                </pre>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-faint">
                复制文本可保留空格与换行；导出 PNG 使用深色背景与等宽字体，适合直接分享。
              </p>
            </PanelSection>
          )
        ) : (
          <>
            <PanelSection title="输入文本" hint={`${Array.from(cardText).length} 字符`}>
              <textarea
                value={cardText}
                onChange={(event) => setCardText(event.target.value)}
                aria-label="分享卡片文本"
                rows={8}
                maxLength={6000}
                placeholder="粘贴或输入长文，实时生成分享卡片…"
                className="w-full resize-y rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2.5 text-[13px] leading-relaxed text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
              />
            </PanelSection>

            <PanelSection
              title="实时预览"
              hint={cardMetrics ? `${cardMetrics.width} × ${cardMetrics.height}` : undefined}
            >
              {cardText.trim() ? (
                <div className="darkroom-canvas flex min-h-56 items-center justify-center overflow-auto rounded-[var(--radius-control)] border border-line p-4">
                  <canvas
                    ref={cardCanvasRef}
                    aria-label="分享卡片预览"
                    className="block h-auto max-h-[68vh] w-auto max-w-full rounded-[6px] shadow-[var(--shadow-panel)]"
                  />
                </div>
              ) : (
                <div className="flex min-h-56 flex-col items-center justify-center rounded-[var(--radius-control)] border border-dashed border-line-strong p-6 text-center">
                  <Type size={30} strokeWidth={1.4} className="text-ink-faint" />
                  <p className="mt-3 text-[12px] text-ink-soft">输入文字后实时生成卡片预览</p>
                </div>
              )}
              <p className="text-[11px] leading-relaxed text-ink-faint">
                自动换行基于真实字宽测量（中英文混排）；导出为无损 PNG，可直接发到社交平台。
              </p>
            </PanelSection>
          </>
        )}
      </div>
    </ToolLayout>
  );
}
