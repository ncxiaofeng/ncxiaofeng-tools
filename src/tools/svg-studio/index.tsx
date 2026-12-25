import {
  Check,
  Copy,
  Download,
  FileCode2,
  Minimize2,
  Palette,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { DropOverlay } from '../../shared/components/DropOverlay';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { useFileDrop } from '../../shared/hooks/useFileDrop';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Switch } from '../../shared/ui/Switch';
import { copyText } from '../../shared/utils/clipboard';
import { canvasToBlob, downloadBlob, formatBytes, toBlobBytes } from '../../shared/utils/image';
import {
  applySvgMonochrome,
  buildIcoFromPngs,
  optimizeSvg,
  parseSvgMetrics,
  prepareSvgForRaster,
  sanitizeSvg,
  SVG_SAMPLES,
} from './engine';

type PreviewBg = 'checker' | 'light' | 'dark';
type ScaleOption = '1' | '2' | '3' | 'custom';

const BG_OPTIONS: ReadonlyArray<{ value: PreviewBg; label: string }> = [
  { value: 'checker', label: '透明棋盘' },
  { value: 'light', label: '浅白纸面' },
  { value: 'dark', label: '暗房深炭' },
];

const SCALE_OPTIONS: ReadonlyArray<{ value: ScaleOption; label: string }> = [
  { value: '1', label: '1×' },
  { value: '2', label: '2×' },
  { value: '3', label: '3×' },
  { value: 'custom', label: '自定义' },
];

const MONO_SWATCHES = ['#111318', '#D93829', '#FFFFFF', '#2563EB', '#15803D', '#A16207'] as const;
const ICO_CANDIDATE_SIZES = [16, 32, 48, 64, 128, 256] as const;

async function rasterizeSvgToPngBytes(
  svgSource: string,
  width: number,
  height: number,
): Promise<{ blob: Blob; bytes: Uint8Array }> {
  const prepared = prepareSvgForRaster(svgSource, width, height);
  const svgBlob = new Blob([prepared], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('SVG 栅格化失败，请检查源码标签是否完整'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('浏览器 Canvas 上下文不可用');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const pngBlob = await canvasToBlob(canvas, 'image/png');
    const arrayBuffer = await pngBlob.arrayBuffer();
    return { blob: pngBlob, bytes: new Uint8Array(arrayBuffer) };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function SvgStudioTool() {
  const [rawSvg, setRawSvg] = useState(SVG_SAMPLES[0]!.code);
  const [fileName, setFileName] = useState('icon');
  const [previewBg, setPreviewBg] = useState<PreviewBg>('checker');
  const [optimizedOn, setOptimizedOn] = useState(true);
  const [monoEnabled, setMonoEnabled] = useState(false);
  const [monoColor, setMonoColor] = useState('#D93829');
  const [scaleOption, setScaleOption] = useState<ScaleOption>('2');
  const [customWidth, setCustomWidth] = useState(512);
  const [customHeight, setCustomHeight] = useState(512);
  const [icoSizes, setIcoSizes] = useState<number[]>([16, 32, 48]);
  const [busyMessage, setBusyMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [copiedSvg, setCopiedSvg] = useState(false);

  const metrics = useMemo(() => parseSvgMetrics(rawSvg), [rawSvg]);

  const optimized = useMemo(() => optimizeSvg(rawSvg), [rawSvg]);

  const effectiveSvg = useMemo(() => {
    const base = optimizedOn ? optimized.output : sanitizeSvg(rawSvg);
    return monoEnabled ? applySvgMonochrome(base, monoColor) : base;
  }, [rawSvg, optimizedOn, optimized.output, monoEnabled, monoColor]);

  // 借助 Blob URL（无 createObjectURL 时降级 data URL）+ <img> 安全沙盒渲染 SVG 预览
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!metrics.valid || !effectiveSvg.trim()) {
      setPreviewUrl(null);
      return undefined;
    }
    const prepared = prepareSvgForRaster(effectiveSvg, metrics.width, metrics.height);
    if (typeof URL.createObjectURL === 'function') {
      const blob = new Blob([prepared], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
      return () => {
        if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
      };
    }
    setPreviewUrl(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(prepared)}`);
    return undefined;
  }, [effectiveSvg, metrics.valid, metrics.width, metrics.height]);

  const exportDimensions = useMemo(() => {
    if (!metrics.valid) return { width: 256, height: 256 };
    if (scaleOption === 'custom') {
      return {
        width: Math.max(1, Math.min(4096, Math.round(customWidth) || 256)),
        height: Math.max(1, Math.min(4096, Math.round(customHeight) || 256)),
      };
    }
    const factor = Number(scaleOption);
    return {
      width: Math.max(1, Math.round(metrics.width * factor)),
      height: Math.max(1, Math.round(metrics.height * factor)),
    };
  }, [metrics.valid, metrics.width, metrics.height, scaleOption, customWidth, customHeight]);

  const handleSvgFiles = useCallback(async (files: File[]) => {
    const file = files.find(
      (f) => f.type === 'image/svg+xml' || f.name.toLowerCase().endsWith('.svg'),
    );
    if (!file) {
      setErrorMessage('请拖入或选择 .svg 矢量文件');
      return;
    }
    try {
      const content = await file.text();
      setRawSvg(content);
      setFileName(file.name.replace(/\.svg$/i, '') || 'icon');
      setErrorMessage('');
    } catch {
      setErrorMessage('读取 SVG 文件失败');
    }
  }, []);

  const { isDragging, handleFiles, openFileDialog, inputRef } = useFileDrop({
    onFiles: handleSvgFiles,
    accept: '.svg,image/svg+xml',
    multiple: false,
  });

  const handleCopySvg = async () => {
    if (!effectiveSvg.trim()) return;
    if (await copyText(effectiveSvg)) {
      setCopiedSvg(true);
      window.setTimeout(() => setCopiedSvg(false), 1500);
    }
  };

  const handleDownloadSvg = () => {
    if (!metrics.valid) return;
    downloadBlob(
      new Blob([effectiveSvg], { type: 'image/svg+xml;charset=utf-8' }),
      `${fileName}${optimizedOn ? '.min' : ''}.svg`,
    );
  };

  const handleExportPng = async () => {
    if (!metrics.valid) return;
    setErrorMessage('');
    setBusyMessage('正在导出 PNG…');
    try {
      const { blob } = await rasterizeSvgToPngBytes(
        effectiveSvg,
        exportDimensions.width,
        exportDimensions.height,
      );
      downloadBlob(
        blob,
        `${fileName}-${exportDimensions.width}x${exportDimensions.height}.png`,
      );
    } catch (cause) {
      setErrorMessage(cause instanceof Error ? cause.message : 'PNG 导出失败');
    } finally {
      setBusyMessage('');
    }
  };

  const handleExportIco = async () => {
    if (!metrics.valid || icoSizes.length === 0) return;
    setErrorMessage('');
    setBusyMessage('正在封装多尺寸 ICO…');
    try {
      const sorted = [...icoSizes].sort((a, b) => a - b);
      const entries = [];
      for (const size of sorted) {
        const { bytes } = await rasterizeSvgToPngBytes(effectiveSvg, size, size);
        entries.push({ size, pngBytes: bytes });
      }
      const icoBytes = buildIcoFromPngs(entries);
      downloadBlob(new Blob([toBlobBytes(icoBytes)], { type: 'image/x-icon' }), `${fileName}.ico`);
    } catch (cause) {
      setErrorMessage(cause instanceof Error ? cause.message : 'ICO 封装失败');
    } finally {
      setBusyMessage('');
    }
  };

  const toggleIcoSize = (size: number) => {
    setIcoSizes((prev) => {
      if (prev.includes(size)) {
        return prev.length > 1 ? prev.filter((s) => s !== size) : prev;
      }
      return [...prev, size].sort((a, b) => a - b);
    });
  };

  const bgClass =
    previewBg === 'checker'
      ? 'checker-canvas'
      : previewBg === 'light'
        ? 'bg-white'
        : 'darkroom-canvas';

  return (
    <ToolLayout
      toolId="svg-studio"
      title="SVG 预览与转换工坊"
      description="实时安全预览、纯本地 SVG 精简压缩、单色覆写与零依赖多倍率 PNG / Favicon .ico 封装导出"
      runtime="local"
      category="image"
      icon="PenTool"
      layout="split"
      headerActions={
        <>
          <Button
            size="sm"
            icon={<Download size={14} />}
            onClick={handleExportPng}
            disabled={!metrics.valid || Boolean(busyMessage)}
          >
            导出 PNG
          </Button>
          <Button
            size="sm"
            variant="primary"
            icon={<Download size={14} />}
            onClick={handleExportIco}
            disabled={!metrics.valid || Boolean(busyMessage)}
          >
            导出 .ico
          </Button>
        </>
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept=".svg,image/svg+xml"
        className="sr-only"
        onChange={(event) => {
          handleFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
      <DropOverlay isDragging={isDragging} />

      <div className="flex flex-col gap-5">
        <PanelSection title="文件与示例" hint="支持拖入 .svg">
          <Button size="sm" icon={<Upload size={14} />} onClick={openFileDialog} className="w-full">
            选择 .svg 文件
          </Button>
          <div className="flex flex-wrap gap-1.5">
            {SVG_SAMPLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => {
                  setRawSvg(sample.code);
                  setFileName(sample.id);
                  setErrorMessage('');
                }}
                className="rounded-[var(--radius-pill)] border border-line bg-elevated px-2.5 py-1 text-[11px] text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
              >
                {sample.name}
              </button>
            ))}
          </div>
        </PanelSection>

        <PanelSection title="精简压缩与单色覆写">
          <div className="flex items-center justify-between gap-2 text-[12px] text-ink-soft">
            <span className="inline-flex items-center gap-1.5">
              <Minimize2 size={13} strokeWidth={1.8} />
              精简压缩 SVG
            </span>
            <Switch checked={optimizedOn} onChange={setOptimizedOn} ariaLabel="精简压缩 SVG" />
          </div>

          <div className="rounded-[var(--radius-control)] border border-line bg-elevated px-3 py-2 text-[11.5px]">
            <div className="flex items-center justify-between tabular-nums">
              <span className="text-ink-faint">原始 → 压缩后</span>
              <span className="font-mono text-ink">
                {formatBytes(optimized.originalBytes)} → {formatBytes(optimized.optimizedBytes)}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between tabular-nums">
              <span className="text-ink-faint">体积节省</span>
              <span
                className="font-mono font-semibold"
                style={{
                  color: optimized.savedBytes > 0 ? 'var(--diff-add-ink)' : 'var(--text-secondary)',
                }}
              >
                {optimized.savedBytes > 0
                  ? `-${formatBytes(optimized.savedBytes)} (${optimized.ratioPercent}%)`
                  : '已最简'}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 text-[12px] text-ink-soft">
            <span className="inline-flex items-center gap-1.5">
              <Palette size={13} strokeWidth={1.8} />
              一键单色覆写
            </span>
            <Switch checked={monoEnabled} onChange={setMonoEnabled} ariaLabel="一键单色覆写" />
          </div>

          {monoEnabled && (
            <div className="flex flex-wrap items-center gap-1.5">
              {MONO_SWATCHES.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  aria-label={`单色 ${swatch}`}
                  aria-pressed={monoColor.toUpperCase() === swatch}
                  onClick={() => setMonoColor(swatch)}
                  className={`h-6 w-6 rounded-full border-2 transition-natural ${
                    monoColor.toUpperCase() === swatch ? 'border-accent scale-110' : 'border-line'
                  }`}
                  style={{ backgroundColor: swatch }}
                />
              ))}
              <input
                type="color"
                aria-label="自定义覆写颜色"
                value={monoColor}
                onChange={(event) => setMonoColor(event.target.value)}
                className="h-7 w-9 cursor-pointer rounded border border-line bg-transparent"
              />
            </div>
          )}
        </PanelSection>

        <PanelSection title="导出 PNG" hint={`${exportDimensions.width} × ${exportDimensions.height} px`}>
          <FluidSegmented
            layoutId="svg-png-scale"
            ariaLabel="PNG 导出倍率"
            options={SCALE_OPTIONS}
            value={scaleOption}
            onChange={setScaleOption}
            compact
          />
          {scaleOption === 'custom' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
                宽 (px)
                <input
                  type="number"
                  min={1}
                  max={4096}
                  value={customWidth}
                  onChange={(event) => setCustomWidth(Number(event.target.value) || 1)}
                  className="h-8 rounded-[var(--radius-control)] border border-line bg-elevated px-2 font-mono text-[12px] tabular-nums text-ink outline-none focus:border-accent"
                />
              </label>
              <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
                高 (px)
                <input
                  type="number"
                  min={1}
                  max={4096}
                  value={customHeight}
                  onChange={(event) => setCustomHeight(Number(event.target.value) || 1)}
                  className="h-8 rounded-[var(--radius-control)] border border-line bg-elevated px-2 font-mono text-[12px] tabular-nums text-ink outline-none focus:border-accent"
                />
              </label>
            </div>
          )}
          <Button
            size="sm"
            icon={<Download size={14} />}
            onClick={handleExportPng}
            disabled={!metrics.valid || Boolean(busyMessage)}
            className="w-full"
          >
            下载 PNG ({exportDimensions.width}×{exportDimensions.height})
          </Button>
        </PanelSection>

        <PanelSection title="Favicon .ico 封装" hint="零依赖多尺寸 PNG-in-ICO">
          <div className="flex flex-wrap gap-1.5">
            {ICO_CANDIDATE_SIZES.map((size) => {
              const checked = icoSizes.includes(size);
              return (
                <button
                  key={size}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggleIcoSize(size)}
                  className={`rounded-[var(--radius-pill)] border px-2.5 py-1 font-mono text-[11px] tabular-nums transition-natural ${
                    checked
                      ? 'border-accent bg-accent-soft text-ink'
                      : 'border-line bg-elevated text-ink-faint hover:text-ink'
                  }`}
                >
                  {size}px
                </button>
              );
            })}
          </div>
          <Button
            size="sm"
            variant="primary"
            icon={<Download size={14} />}
            onClick={handleExportIco}
            disabled={!metrics.valid || Boolean(busyMessage)}
            className="w-full"
          >
            封装导出 .ico（含 {icoSizes.length} 组尺寸）
          </Button>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        {/* 预览舞台 */}
        <section className="surface-card overflow-hidden rounded-[var(--radius-card)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[13px] font-semibold text-ink">实时预览</h2>
              {metrics.valid && (
                <span className="font-mono text-[11px] tabular-nums text-ink-faint">
                  {metrics.width} × {metrics.height}
                  {metrics.viewBox ? ` · viewBox="${metrics.viewBox}"` : ''} · {metrics.elementCount}{' '}
                  个图元
                </span>
              )}
            </div>
            <FluidSegmented
              layoutId="svg-preview-bg"
              ariaLabel="预览底色"
              options={BG_OPTIONS}
              value={previewBg}
              onChange={setPreviewBg}
              compact
              className="w-[232px]"
            />
          </div>

          <div
            className={`flex min-h-72 items-center justify-center p-8 transition-natural ${bgClass}`}
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt="SVG 实时预览"
                className="max-h-64 max-w-full object-contain drop-shadow-sm"
                style={{ minWidth: 64, minHeight: 64 }}
              />
            ) : (
              <p className="text-[13px] text-ink-faint">
                {metrics.error ?? '输入有效 SVG 源码即可实时预览'}
              </p>
            )}
          </div>
          {(busyMessage || errorMessage) && (
            <div
              role={errorMessage ? 'alert' : 'status'}
              className="border-t border-line bg-accent-soft px-4 py-2 text-[12px] text-ink"
            >
              {errorMessage || busyMessage}
            </div>
          )}
        </section>

        {/* 源码编辑与优化输出 */}
        <section className="surface-card rounded-[var(--radius-card)] p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="svg-source-input" className="text-[13px] font-semibold text-ink">
              SVG 源码
            </label>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                icon={copiedSvg ? <Check size={14} /> : <Copy size={14} />}
                onClick={handleCopySvg}
                disabled={!metrics.valid}
              >
                {copiedSvg ? '已复制结果' : '复制当前 SVG'}
              </Button>
              <Button
                size="sm"
                icon={<FileCode2 size={14} />}
                onClick={handleDownloadSvg}
                disabled={!metrics.valid}
              >
                下载 .svg
              </Button>
            </div>
          </div>

          <textarea
            id="svg-source-input"
            spellCheck={false}
            value={rawSvg}
            onChange={(event) => setRawSvg(event.target.value)}
            placeholder="在此粘贴 <svg>…</svg> 源码，或直接将 .svg 文件拖入页面…"
            className="min-h-48 w-full resize-y rounded-[var(--radius-control)] border border-line bg-canvas p-3 font-mono text-[12px] leading-relaxed text-ink outline-none transition-natural focus:border-line-strong"
          />

          {metrics.valid && (optimizedOn || monoEnabled) && (
            <div className="mt-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-ink-faint">
                <span>处理后输出预览（{optimizedOn ? '已精简' : '未压缩'}{monoEnabled ? ` · 单色 ${monoColor}` : ''}）</span>
                <span className="font-mono tabular-nums">{formatBytes(effectiveSvg.length)}</span>
              </div>
              <pre className="max-h-36 overflow-auto rounded-[var(--radius-control)] border border-line bg-elevated p-3 font-mono text-[11px] leading-relaxed text-ink-soft">
                {effectiveSvg}
              </pre>
            </div>
          )}
        </section>
      </div>
    </ToolLayout>
  );
}
