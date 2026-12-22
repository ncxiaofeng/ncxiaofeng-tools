import { Check, Copy, Download, ExternalLink, ImagePlus, QrCode, ScanLine, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { DropOverlay } from '../../shared/components/DropOverlay';
import { PanelSection } from '../../shared/components/PanelSection';
import { useClipboardPaste } from '../../shared/hooks/useClipboardPaste';
import { useFileDrop } from '../../shared/hooks/useFileDrop';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import { copyText } from '../../shared/utils/clipboard';
import {
  canvasToBlob,
  downloadBlob,
  IMAGE_ACCEPT,
  loadImage,
  revokeImage,
  type LoadedImage,
} from '../../shared/utils/image';

type Mode = 'generate' | 'decode';
type Ecc = 'L' | 'M' | 'Q' | 'H';

function isSafeHttpUrl(text: string): boolean {
  try {
    const url = new URL(text.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('图片解码失败'));
    img.src = url;
  });
}

export default function QrcodeStudio() {
  const [mode, setMode] = useState<Mode>('generate');
  const [text, setText] = useState('https://fengtools.local');
  const [dark, setDark] = useState('#111318');
  const [light, setLight] = useState('#FFFFFF');
  const [ecc, setEcc] = useState<Ecc>('M');
  const [margin, setMargin] = useState(4);
  const [size, setSize] = useState(512);
  const [logo, setLogo] = useState<LoadedImage | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [decoded, setDecoded] = useState<string | null>(null);
  const [decodeFile, setDecodeFile] = useState<LoadedImage | null>(null);
  const [copied, setCopied] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<LoadedImage | null>(null);
  const decodeRef = useRef<LoadedImage | null>(null);
  logoRef.current = logo;
  decodeRef.current = decodeFile;

  const decodeFiles = useCallback(async (files: File[]) => {
    const file = files.find((candidate) => candidate.type.startsWith('image/'));
    if (!file) return;
    try {
      const loaded = await loadImage(file);
      setDecodeFile((prev) => {
        revokeImage(prev);
        return loaded;
      });
      const scale = Math.min(1, 1600 / loaded.width, 1600 / loaded.height);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(loaded.width * scale));
      canvas.height = Math.max(1, Math.round(loaded.height * scale));
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Canvas 不可用');
      const img = await loadImageFromUrl(loaded.url);
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
      const result = jsQR(imageData.data, canvas.width, canvas.height, { inversionAttempts: 'attemptBoth' });
      setDecoded(result?.data ?? null);
      setError(result ? null : '未识别到二维码，请尝试更清晰、对比度更高的图片。');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '识别失败');
    }
  }, []);

  const { isDragging, handleFiles, openFileDialog, inputRef } = useFileDrop({
    onFiles: decodeFiles,
    accept: IMAGE_ACCEPT,
    disabled: mode !== 'decode',
  });
  useClipboardPaste({
    onFiles: decodeFiles,
    accept: IMAGE_ACCEPT,
    multiple: false,
    disabled: mode !== 'decode',
  });

  // 生成二维码预览（含可选中心 Logo）
  useEffect(() => {
    if (mode !== 'generate') return;
    let cancelled = false;
    let objectUrl: string | null = null;
    (async () => {
      try {
        if (!text.trim()) {
          setPreviewUrl(null);
          setError(null);
          return;
        }
        const dataUrl = await QRCode.toDataURL(text, {
          errorCorrectionLevel: ecc,
          margin,
          width: size,
          color: { dark, light },
        });
        if (cancelled) return;
        if (!logo) {
          setPreviewUrl(dataUrl);
          setError(null);
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas 不可用');
        const [qrImg, logoImg] = await Promise.all([loadImageFromUrl(dataUrl), loadImageFromUrl(logo.url)]);
        if (cancelled) return;
        context.drawImage(qrImg, 0, 0, size, size);
        const logoSize = Math.round(size * 0.2);
        const x = Math.round((size - logoSize) / 2);
        const y = Math.round((size - logoSize) / 2);
        context.fillStyle = light;
        context.fillRect(x - 6, y - 6, logoSize + 12, logoSize + 12);
        context.drawImage(logoImg, x, y, logoSize, logoSize);
        const blob = await canvasToBlob(canvas, 'image/png');
        objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
        setError(null);
      } catch (cause) {
        if (!cancelled) {
          setPreviewUrl(null);
          setError(cause instanceof Error ? cause.message : '二维码生成失败（内容可能过长）');
        }
      }
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mode, text, dark, light, ecc, margin, size, logo]);

  useEffect(() => () => {
    revokeImage(logoRef.current);
    revokeImage(decodeRef.current);
  }, []);

  const exportPng = async () => {
    if (!previewUrl) return;
    const img = await loadImageFromUrl(previewUrl);
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || size;
    canvas.height = img.naturalHeight || size;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    downloadBlob(await canvasToBlob(canvas, 'image/png'), 'qrcode.png');
  };

  const exportSvg = async () => {
    try {
      const svg = await QRCode.toString(text, {
        type: 'svg',
        errorCorrectionLevel: ecc,
        margin,
        width: size,
        color: { dark, light },
      });
      downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'qrcode.svg');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'SVG 导出失败');
    }
  };

  const copyDecoded = async () => {
    if (!decoded) return;
    if (await copyText(decoded)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    }
  };

  return (
    <ToolLayout
      toolId="qrcode-studio"
      title="二维码生成与识别"
      description="离线定制高清二维码，拖放或粘贴图片瞬间解码文本"
      runtime="local"
      category="query"
      icon="QrCode"
      headerActions={
        mode === 'generate' && previewUrl ? (
          <>
            <Button size="sm" icon={<Download size={14} />} onClick={exportPng}>
              PNG
            </Button>
            <Button size="sm" variant="primary" icon={<Download size={14} />} onClick={exportSvg}>
              SVG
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
      <input
        ref={logoInputRef}
        type="file"
        accept={IMAGE_ACCEPT}
        className="sr-only"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          try {
            const loaded = await loadImage(file);
            setLogo((prev) => {
              revokeImage(prev);
              return loaded;
            });
          } catch {
            // 忽略无效 Logo
          }
        }}
      />
      <DropOverlay isDragging={isDragging} />

      <div className="flex flex-col gap-5">
        <PanelSection title="模式">
          <FluidSegmented
            layoutId="qr-mode"
            ariaLabel="二维码模式"
            options={[
              { value: 'generate', label: '生成二维码' },
              { value: 'decode', label: '识别解码' },
            ]}
            value={mode}
            onChange={setMode}
          />
        </PanelSection>

        {mode === 'generate' ? (
          <>
            <PanelSection title="内容">
              <textarea
                value={text}
                onChange={(event) => setText(event.target.value)}
                rows={3}
                placeholder="输入文本或链接"
                aria-label="二维码内容"
                className="w-full resize-none rounded-[var(--radius-control)] border border-line bg-elevated p-2.5 text-[12px] leading-relaxed text-ink placeholder:text-ink-faint"
              />
            </PanelSection>

            <PanelSection title="外观">
              <div className="grid grid-cols-2 gap-3">
                <label className="flex items-center gap-2 text-[12px] text-ink-soft">
                  前景
                  <input
                    type="color"
                    value={dark}
                    onChange={(event) => setDark(event.target.value)}
                    className="h-7 w-9 cursor-pointer rounded border border-line bg-elevated"
                  />
                </label>
                <label className="flex items-center gap-2 text-[12px] text-ink-soft">
                  背景
                  <input
                    type="color"
                    value={light}
                    onChange={(event) => setLight(event.target.value)}
                    className="h-7 w-9 cursor-pointer rounded border border-line bg-elevated"
                  />
                </label>
              </div>
              <div>
                <p className="mb-1.5 text-[12px] text-ink-soft">容错级别</p>
                <FluidSegmented
                  layoutId="qr-ecc"
                  ariaLabel="容错级别"
                  options={(['L', 'M', 'Q', 'H'] as const).map((level) => ({ value: level, label: level }))}
                  value={ecc}
                  onChange={setEcc}
                  compact
                />
              </div>
              <Slider label="静区边距" min={0} max={8} value={margin} onChange={setMargin} />
              <Slider label="导出尺寸" min={256} max={1024} step={64} value={size} onChange={setSize} />
            </PanelSection>

            <PanelSection title="中心 Logo" hint="建议开启 Q / H 容错">
              <div className="flex gap-2">
                <Button size="sm" icon={<ImagePlus size={14} />} onClick={() => logoInputRef.current?.click()} className="flex-1">
                  {logo ? '更换 Logo' : '添加 Logo'}
                </Button>
                {logo && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Trash2 size={14} />}
                    onClick={() => {
                      revokeImage(logo);
                      setLogo(null);
                    }}
                    aria-label="移除 Logo"
                  />
                )}
              </div>
              <p className="text-[11px] text-ink-faint">SVG 导出为纯矢量二维码（不含中心 Logo）。</p>
            </PanelSection>
          </>
        ) : (
          <PanelSection title="上传二维码图片">
            <Button icon={<ImagePlus size={15} />} onClick={openFileDialog}>
              选择图片 / 拖放 / Ctrl+V
            </Button>
            {decodeFile && (
              <div className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 text-[12px]">
                <span className="truncate text-ink">{decodeFile.file.name}</span>
                <button
                  type="button"
                  aria-label="移除图片"
                  onClick={() => {
                    revokeImage(decodeFile);
                    setDecodeFile(null);
                    setDecoded(null);
                    setError(null);
                  }}
                  className="text-ink-faint hover:text-accent"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            )}
          </PanelSection>
        )}
      </div>

      <div className="flex flex-col gap-5">
        {mode === 'generate' ? (
          <div className="surface-card flex min-h-80 flex-col items-center justify-center rounded-[var(--radius-card)] p-8">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="二维码预览"
                className="h-auto max-h-[58vh] max-w-full rounded-[var(--radius-control)] border border-line shadow-[var(--shadow-panel)]"
              />
            ) : (
              <div className="text-center">
                <QrCode size={30} strokeWidth={1.5} className="mx-auto text-ink-faint" />
                <p className="mt-4 text-[13px] font-medium text-ink">{error ?? '输入内容即可实时生成二维码'}</p>
                <p className="mt-1 font-mono text-[11px] text-ink-faint">纯本地离线生成 · 零上传</p>
              </div>
            )}
            {error && previewUrl && <p className="mt-3 text-[12px] text-accent">{error}</p>}
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="darkroom-canvas flex min-h-72 items-center justify-center rounded-[var(--radius-card)] border border-line p-6">
              {decodeFile ? (
                <img src={decodeFile.url} alt="待识别图片" className="max-h-[54vh] max-w-full rounded-[6px] shadow-[var(--shadow-panel)]" />
              ) : (
                <div className="text-center">
                  <ScanLine size={30} strokeWidth={1.5} className="mx-auto text-ink-faint" />
                  <p className="mt-4 text-[13px] font-medium text-ink">拖入或粘贴二维码图片</p>
                  <p className="mt-1 font-mono text-[11px] text-ink-faint">jsQR 纯离线解码 · 支持 Ctrl / ⌘ + V</p>
                </div>
              )}
            </div>
            {decoded !== null && (
              <div className="surface-card rounded-[var(--radius-card)] p-4">
                <div className="mb-2 flex items-baseline justify-between">
                  <h2 className="text-[13px] font-semibold text-ink">识别结果</h2>
                  <span className="font-mono text-[11px] text-ink-faint">{decoded.length} 字符</span>
                </div>
                <p className="break-all rounded-[var(--radius-control)] border border-line bg-elevated p-3 font-mono text-[12px] text-ink">
                  {decoded}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" variant="primary" icon={copied ? <Check size={14} /> : <Copy size={14} />} onClick={copyDecoded}>
                    {copied ? '已复制' : '一键复制'}
                  </Button>
                  {isSafeHttpUrl(decoded) && (
                    <a
                      href={decoded}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] border border-line bg-surface px-3 text-[13px] font-medium text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
                    >
                      <ExternalLink size={14} /> 安全打开链接
                    </a>
                  )}
                </div>
              </div>
            )}
            {error && <p className="rounded-[var(--radius-control)] border border-accent/40 bg-accent-soft px-3 py-2 text-[12px] text-ink">{error}</p>}
          </div>
        )}
      </div>
    </ToolLayout>
  );
}
