import {
  ArrowDown,
  ArrowUp,
  Download,
  FileImage,
  FileText,
  ImagePlus,
  LoaderCircle,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DropOverlay } from '../../shared/components/DropOverlay';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { useClipboardPaste } from '../../shared/hooks/useClipboardPaste';
import { useFileDrop } from '../../shared/hooks/useFileDrop';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { Slider } from '../../shared/ui/Slider';
import { buildZip, downloadBlob, formatBytes, toBlobBytes } from '../../shared/utils/image';
import {
  applyTextWatermark,
  createPdfFromImages,
  extractPdfPages,
  getPdfPageCount,
  mergePdfBytes,
  type ImageToPdfLayout,
} from './engine/pdf';
import { formatPageRanges, parsePageRanges } from './engine/ranges';
import { renderWatermarkPng } from './engine/watermarkCanvas';

type Mode = 'merge' | 'split' | 'images' | 'watermark';

interface PdfItem {
  id: string;
  file: File;
  bytes: Uint8Array;
  pageCount: number;
}

interface ImageItem {
  id: string;
  file: File;
  url: string;
}

const PDF_ACCEPT = 'application/pdf,.pdf';
const PDF_IMAGE_ACCEPT = 'image/jpeg,image/png,.jpg,.jpeg,.png';

const MODE_OPTIONS = [
  { value: 'merge' as const, label: '合并 PDF' },
  { value: 'split' as const, label: '拆分提取' },
  { value: 'images' as const, label: '图片转 PDF' },
  { value: 'watermark' as const, label: '文字水印' },
];

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : '操作失败，请重试';
}

function baseName(filename: string): string {
  return filename.replace(/\.[^.]+$/, '') || 'document';
}

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

function isSupportedImage(file: File): boolean {
  return file.type === 'image/jpeg' || file.type === 'image/png' || /\.(jpe?g|png)$/i.test(file.name);
}

function uniqueEntryName(name: string, used: Set<string>): string {
  if (!used.has(name)) {
    used.add(name);
    return name;
  }
  let index = 2;
  let candidate = name.replace(/(\.[^.]+)$/, `-${index}$1`);
  while (used.has(candidate)) {
    index += 1;
    candidate = name.replace(/(\.[^.]+)$/, `-${index}$1`);
  }
  used.add(candidate);
  return candidate;
}

async function readPdfItem(file: File, id: string): Promise<PdfItem> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const pageCount = await getPdfPageCount(bytes);
  return { id, file, bytes, pageCount };
}

function savePdf(bytes: Uint8Array, filename: string): void {
  downloadBlob(new Blob([toBlobBytes(bytes)], { type: 'application/pdf' }), filename);
}

function WorkspaceEmpty({
  icon,
  title,
  hint,
}: {
  icon: ReactNode;
  title: string;
  hint: string;
}) {
  return (
    <div className="surface-card flex min-h-80 flex-col items-center justify-center rounded-[var(--radius-card)] border border-dashed border-line-strong p-8 text-center">
      <span className="text-ink-faint">{icon}</span>
      <p className="mt-4 text-[13px] font-medium text-ink">{title}</p>
      <p className="mt-1 max-w-md font-mono text-[11px] leading-relaxed text-ink-faint">{hint}</p>
    </div>
  );
}

function PdfQueue({
  items,
  onMove,
  onRemove,
}: {
  items: readonly PdfItem[];
  onMove?: (index: number, direction: -1 | 1) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      {items.map((item, index) => (
        <div
          key={item.id}
          className="flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-elevated p-2 transition-natural hover:border-line-strong"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] bg-surface text-ink-soft">
            <FileText size={17} strokeWidth={1.7} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12px] font-medium text-ink" title={item.file.name}>
              {item.file.name}
            </span>
            <span className="block font-mono text-[11px] tabular-nums text-ink-faint">
              {item.pageCount} 页 · {formatBytes(item.file.size)}
            </span>
          </span>
          {onMove && (
            <>
              <Button
                size="sm"
                variant="ghost"
                icon={<ArrowUp size={14} />}
                aria-label={`上移 ${item.file.name}`}
                disabled={index === 0}
                onClick={() => onMove(index, -1)}
              />
              <Button
                size="sm"
                variant="ghost"
                icon={<ArrowDown size={14} />}
                aria-label={`下移 ${item.file.name}`}
                disabled={index === items.length - 1}
                onClick={() => onMove(index, 1)}
              />
            </>
          )}
          <Button
            size="sm"
            variant="ghost"
            icon={<Trash2 size={14} />}
            aria-label={`删除 ${item.file.name}`}
            onClick={() => onRemove(item.id)}
          />
        </div>
      ))}
    </div>
  );
}

function ImageQueue({
  items,
  onMove,
  onRemove,
}: {
  items: readonly ImageItem[];
  onMove: (index: number, direction: -1 | 1) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      {items.map((item, index) => (
        <div
          key={item.id}
          className="flex items-center gap-2 rounded-[var(--radius-control)] border border-line bg-elevated p-2 transition-natural hover:border-line-strong"
        >
          <img
            src={item.url}
            alt=""
            className="h-10 w-10 shrink-0 rounded-[6px] border border-line object-cover"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[12px] font-medium text-ink" title={item.file.name}>
              {item.file.name}
            </span>
            <span className="block font-mono text-[11px] tabular-nums text-ink-faint">
              {formatBytes(item.file.size)}
            </span>
          </span>
          <Button
            size="sm"
            variant="ghost"
            icon={<ArrowUp size={14} />}
            aria-label={`上移 ${item.file.name}`}
            disabled={index === 0}
            onClick={() => onMove(index, -1)}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={<ArrowDown size={14} />}
            aria-label={`下移 ${item.file.name}`}
            disabled={index === items.length - 1}
            onClick={() => onMove(index, 1)}
          />
          <Button
            size="sm"
            variant="ghost"
            icon={<Trash2 size={14} />}
            aria-label={`删除 ${item.file.name}`}
            onClick={() => onRemove(item.id)}
          />
        </div>
      ))}
    </div>
  );
}

/** WP-5：PDF 全集工具箱 —— 合并、拆分提取、图片转 PDF 与中文安全文字水印。 */
export default function PdfToolbox() {
  const [mode, setMode] = useState<Mode>('merge');
  const [pdfItems, setPdfItems] = useState<PdfItem[]>([]);
  const [splitItem, setSplitItem] = useState<PdfItem | null>(null);
  const [rangeExpr, setRangeExpr] = useState('1');
  const [imageItems, setImageItems] = useState<ImageItem[]>([]);
  const [imageLayout, setImageLayout] = useState<ImageToPdfLayout>('a4');
  const [watermarkText, setWatermarkText] = useState('仅供内部使用');
  const [watermarkFontSize, setWatermarkFontSize] = useState(40);
  const [watermarkOpacity, setWatermarkOpacity] = useState(0.22);
  const [watermarkRotation, setWatermarkRotation] = useState(-30);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(0);
  const imageItemsRef = useRef<ImageItem[]>([]);
  imageItemsRef.current = imageItems;

  useEffect(
    () => () => {
      imageItemsRef.current.forEach((item) => URL.revokeObjectURL(item.url));
    },
    [],
  );

  const handleIncoming = useCallback(
    async (files: File[]) => {
      setError(null);
      try {
        if (mode === 'images') {
          const candidates = files.filter(isSupportedImage);
          if (candidates.length === 0) {
            setError('请选择 JPEG / PNG 图片');
            return;
          }
          const created: ImageItem[] = candidates.map((file) => {
            nextId.current += 1;
            return { id: `image-${nextId.current}`, file, url: URL.createObjectURL(file) };
          });
          setImageItems((previous) => [...previous, ...created]);
          return;
        }

        if (mode === 'split') {
          const file = files.find(isPdfFile);
          if (!file) {
            setError('请选择一份 PDF 文件');
            return;
          }
          nextId.current += 1;
          const item = await readPdfItem(file, `pdf-${nextId.current}`);
          setSplitItem(item);
          setRangeExpr(item.pageCount === 1 ? '1' : `1-${item.pageCount}`);
          return;
        }

        const candidates = files.filter(isPdfFile);
        if (candidates.length === 0) {
          setError('请选择 PDF 文件');
          return;
        }
        const added: PdfItem[] = [];
        const problems: string[] = [];
        for (const file of candidates) {
          try {
            nextId.current += 1;
            added.push(await readPdfItem(file, `pdf-${nextId.current}`));
          } catch (cause) {
            problems.push(`${file.name}：${errorMessage(cause)}`);
          }
        }
        if (added.length > 0) setPdfItems((previous) => [...previous, ...added]);
        if (problems.length > 0) setError(problems.join('；'));
      } catch (cause) {
        setError(errorMessage(cause));
      }
    },
    [mode],
  );

  const multiple = mode !== 'split';
  const accept = mode === 'images' ? PDF_IMAGE_ACCEPT : PDF_ACCEPT;
  const { isDragging, handleFiles, openFileDialog, inputRef } = useFileDrop({
    onFiles: handleIncoming,
    accept,
    multiple,
  });

  useClipboardPaste({
    onFiles: handleIncoming,
    accept: PDF_IMAGE_ACCEPT,
    multiple: true,
    disabled: mode !== 'images',
  });

  const rangeResult = useMemo((): { pages: number[]; error: string | null } => {
    if (!splitItem) return { pages: [], error: null };
    try {
      return { pages: parsePageRanges(rangeExpr, splitItem.pageCount), error: null };
    } catch (cause) {
      return { pages: [], error: errorMessage(cause) };
    }
  }, [rangeExpr, splitItem]);

  const totalPdfPages = pdfItems.reduce((sum, item) => sum + item.pageCount, 0);

  const canExport = (() => {
    if (busy) return false;
    if (mode === 'merge') return pdfItems.length > 0;
    if (mode === 'split') {
      return Boolean(splitItem) && rangeResult.error === null && rangeResult.pages.length > 0;
    }
    if (mode === 'images') return imageItems.length > 0;
    return pdfItems.length > 0 && watermarkText.trim().length > 0;
  })();

  const primaryLabel =
    mode === 'merge'
      ? '合并导出'
      : mode === 'split'
        ? '提取导出'
        : mode === 'images'
          ? '生成 PDF'
          : '应用水印并导出';

  const movePdf = (index: number, direction: -1 | 1) => {
    setPdfItems((previous) => {
      const target = index + direction;
      if (target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    setImageItems((previous) => {
      const target = index + direction;
      if (target < 0 || target >= previous.length) return previous;
      const next = [...previous];
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });
  };

  const removeImage = (id: string) => {
    setImageItems((previous) => {
      const target = previous.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return previous.filter((item) => item.id !== id);
    });
  };

  const handleExport = async () => {
    if (!canExport) return;
    setError(null);
    setBusy(true);
    try {
      if (mode === 'merge') {
        const bytes = await mergePdfBytes(pdfItems.map((item) => item.bytes));
        savePdf(bytes, 'merged.pdf');
        return;
      }

      if (mode === 'split') {
        if (!splitItem) return;
        const bytes = await extractPdfPages(splitItem.bytes, rangeResult.pages);
        savePdf(bytes, `${baseName(splitItem.file.name)}-extracted.pdf`);
        return;
      }

      if (mode === 'images') {
        const inputs = await Promise.all(
          imageItems.map(async (item) => ({
            bytes: new Uint8Array(await item.file.arrayBuffer()),
            name: item.file.name,
          })),
        );
        const bytes = await createPdfFromImages(inputs, imageLayout);
        savePdf(bytes, 'images.pdf');
        return;
      }

      const entries: { name: string; data: Uint8Array }[] = [];
      const usedNames = new Set<string>();
      for (const item of pdfItems) {
        const output = await applyTextWatermark(
          item.bytes,
          {
            text: watermarkText,
            fontSize: watermarkFontSize,
            opacity: watermarkOpacity,
            rotation: watermarkRotation,
          },
          renderWatermarkPng,
        );
        entries.push({
          name: uniqueEntryName(`${baseName(item.file.name)}-watermarked.pdf`, usedNames),
          data: output,
        });
      }

      if (entries.length === 1) {
        savePdf(entries[0]!.data, entries[0]!.name);
      } else {
        downloadBlob(await buildZip(entries), 'watermarked-pdfs.zip');
      }
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ToolLayout
      toolId="pdf-toolbox"
      title="PDF 全能工具箱"
      description="合并、拆分提取、图片转 PDF 与中文安全文字水印，全程在浏览器本地完成"
      runtime="wasm"
      category="daily"
      icon="FileText"
      headerActions={
        <Button
          size="sm"
          variant="primary"
          icon={
            busy ? (
              <LoaderCircle size={14} className="animate-spin" />
            ) : (
              <Download size={14} />
            )
          }
          onClick={handleExport}
          disabled={!canExport}
        >
          {busy ? '处理中…' : primaryLabel}
        </Button>
      }
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="sr-only"
        onChange={(event) => {
          handleFiles(Array.from(event.target.files ?? []));
          event.target.value = '';
        }}
      />
      <DropOverlay isDragging={isDragging} />

      {/* 左侧：模式与参数控制 */}
      <div className="flex flex-col gap-5">
        <PanelSection title="工作模式" hint="pdf-lib 本地处理">
          <FluidSegmented
            layoutId="pdf-toolbox-mode"
            ariaLabel="PDF 工具模式"
            options={MODE_OPTIONS}
            value={mode}
            onChange={(value) => {
              setMode(value);
              setError(null);
            }}
            compact
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">
            所有 PDF 与图片只在浏览器内存中解析，不会上传到服务器。支持多选、拖放与图片粘贴。
          </p>
        </PanelSection>

        {mode === 'merge' && (
          <PanelSection title="添加 PDF" hint={`${pdfItems.length} 份 / ${totalPdfPages} 页`}>
            <Button icon={<UploadCloud size={15} />} onClick={openFileDialog}>
              选择 PDF / 拖放到页面
            </Button>
            <p className="text-[12px] leading-relaxed text-ink-soft">
              可一次选择多份 PDF；在右侧队列中调整顺序，点击右上角「合并导出」生成新文件。
            </p>
          </PanelSection>
        )}

        {mode === 'split' && (
          <>
            <PanelSection title="上传 PDF" hint={splitItem ? `${splitItem.pageCount} 页` : '单选'}>
              <Button icon={<UploadCloud size={15} />} onClick={openFileDialog}>
                {splitItem ? '更换 PDF' : '选择 PDF / 拖放到页面'}
              </Button>
              {splitItem && (
                <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-2.5">
                  <p className="truncate text-[12px] font-medium text-ink" title={splitItem.file.name}>
                    {splitItem.file.name}
                  </p>
                  <p className="mt-1 font-mono text-[11px] tabular-nums text-ink-faint">
                    {splitItem.pageCount} 页 · {formatBytes(splitItem.file.size)}
                  </p>
                </div>
              )}
            </PanelSection>

            <PanelSection title="页码范围" hint="去重保序">
              <input
                type="text"
                value={rangeExpr}
                onChange={(event) => setRangeExpr(event.target.value)}
                disabled={!splitItem}
                placeholder="例如 1-3, 5, 8-10"
                aria-label="页码范围"
                spellCheck={false}
                className="h-9 w-full rounded-[var(--radius-control)] border border-line bg-elevated px-3 font-mono text-[12px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent disabled:opacity-50"
              />
              <p className="text-[11px] leading-relaxed text-ink-faint">
                支持英文 / 中文逗号与区间连接符；表达式非法或页码越界时将即时提示，不会导出错误页面。
              </p>
            </PanelSection>
          </>
        )}

        {mode === 'images' && (
          <>
            <PanelSection title="添加图片" hint={`${imageItems.length} 张`}>
              <Button icon={<ImagePlus size={15} />} onClick={openFileDialog}>
                选择 JPEG / PNG / 拖放到页面
              </Button>
              <p className="text-[11px] leading-relaxed text-ink-faint">
                每张图片生成一页 PDF，JPEG 直接嵌入、PNG 保留透明与无损画质。
              </p>
            </PanelSection>

            <PanelSection title="页面布局">
              <FluidSegmented
                layoutId="pdf-image-layout"
                ariaLabel="图片转 PDF 页面布局"
                options={[
                  { value: 'a4', label: 'A4 居中适配' },
                  { value: 'original', label: '按原图尺寸' },
                ]}
                value={imageLayout}
                onChange={setImageLayout}
              />
              <p className="text-[11px] leading-relaxed text-ink-faint">
                A4 模式会在 595 × 842 pt 页面上等比缩放并居中，保留 24pt 白边；原图模式按像素 1:1 生成单页。
              </p>
            </PanelSection>
          </>
        )}

        {mode === 'watermark' && (
          <>
            <PanelSection title="添加 PDF" hint={`${pdfItems.length} 份`}>
              <Button icon={<UploadCloud size={15} />} onClick={openFileDialog}>
                选择 PDF / 拖放到页面
              </Button>
              <p className="text-[11px] leading-relaxed text-ink-faint">
                可批量选择；每份 PDF 的每一页都会叠加同一水印，导出时多份自动打包为 ZIP。
              </p>
            </PanelSection>

            <PanelSection title="水印样式" hint="逐页居中">
              <label className="flex flex-col gap-1.5 text-[12px] text-ink-soft">
                <span>水印文字</span>
                <input
                  type="text"
                  value={watermarkText}
                  onChange={(event) => setWatermarkText(event.target.value)}
                  placeholder="输入中文 / 英文水印文字"
                  aria-label="水印文字"
                  className="h-9 w-full rounded-[var(--radius-control)] border border-line bg-elevated px-3 text-[12px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
                />
              </label>
              <Slider
                label="字号 (pt)"
                min={12}
                max={120}
                step={1}
                value={watermarkFontSize}
                onChange={setWatermarkFontSize}
              />
              <Slider
                label="透明度 (0–1)"
                min={0.05}
                max={1}
                step={0.05}
                value={watermarkOpacity}
                onChange={setWatermarkOpacity}
              />
              <Slider
                label="旋转角度 (°)"
                min={-90}
                max={90}
                step={1}
                value={watermarkRotation}
                onChange={setWatermarkRotation}
              />
              <p className="text-[11px] leading-relaxed text-ink-faint">
                含中文等非 ASCII 字符时，会自动通过离屏 Canvas 渲染成高清透明 PNG 贴图后嵌入，避免标准字体 WinAnsi 编码错误。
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

      {/* 右侧：队列与结果预览 */}
      <div className="flex flex-col gap-5">
        {mode === 'merge' && (
          pdfItems.length === 0 ? (
            <WorkspaceEmpty
              icon={<FileText size={34} strokeWidth={1.4} />}
              title="添加 PDF 后在这里排序与合并"
              hint="支持多份 / 多页 PDF · 列表顺序即合并顺序 · 全程本地处理"
            />
          ) : (
            <PanelSection title="合并队列" hint={`${pdfItems.length} 份 · 共 ${totalPdfPages} 页`}>
              <PdfQueue
                items={pdfItems}
                onMove={movePdf}
                onRemove={(id) => setPdfItems((previous) => previous.filter((item) => item.id !== id))}
              />
              <p className="text-[11px] leading-relaxed text-ink-faint">
                使用上下箭头调整顺序；导出文件为「merged.pdf」，共 {totalPdfPages} 页。
              </p>
            </PanelSection>
          )
        )}

        {mode === 'split' && (
          !splitItem ? (
            <WorkspaceEmpty
              icon={<FileText size={34} strokeWidth={1.4} />}
              title="先选择一份 PDF"
              hint="加载后输入 1-3, 5, 8-10 之类的页码范围，即可提取为新 PDF"
            />
          ) : (
            <PanelSection title="提取预览" hint={`原文 ${splitItem.pageCount} 页`}>
              {rangeResult.error ? (
                <div
                  role="alert"
                  className="rounded-[var(--radius-control)] border border-accent/30 bg-accent-soft px-3 py-2.5 text-[12px] leading-relaxed text-accent"
                >
                  {rangeResult.error}
                </div>
              ) : (
                <>
                  <div className="rounded-[var(--radius-control)] border border-line bg-elevated p-3">
                    <p className="font-mono text-[12px] tabular-nums text-ink">
                      已选 {rangeResult.pages.length} 页
                    </p>
                    <p className="mt-1 break-all text-[12px] leading-relaxed text-ink-soft">
                      {formatPageRanges(rangeResult.pages) || '—'}
                    </p>
                  </div>
                  <p className="text-[11px] leading-relaxed text-ink-faint">
                    输出页面按照表达式中的首次出现顺序排列；重叠范围会去重，越界与倒序会立即报错。
                  </p>
                </>
              )}
            </PanelSection>
          )
        )}

        {mode === 'images' && (
          imageItems.length === 0 ? (
            <WorkspaceEmpty
              icon={<FileImage size={34} strokeWidth={1.4} />}
              title="添加 JPEG / PNG 后在这里排序"
              hint="每张图片一页 · A4 居中或按原图尺寸 · 支持拖放 / 多选 / 图片粘贴"
            />
          ) : (
            <PanelSection
              title="图片队列"
              hint={`${imageItems.length} 张 · ${imageLayout === 'a4' ? 'A4 居中适配' : '原图尺寸'}`}
            >
              <ImageQueue items={imageItems} onMove={moveImage} onRemove={removeImage} />
              <p className="text-[11px] leading-relaxed text-ink-faint">
                列表从上到下对应 PDF 页码；使用上下箭头调整顺序，点击「生成 PDF」导出。
              </p>
            </PanelSection>
          )
        )}

        {mode === 'watermark' && (
          <>
            <PanelSection title="水印预览" hint={`${watermarkFontSize}pt · ${Math.round(watermarkOpacity * 100)}% · ${watermarkRotation}°`}>
              <div className="darkroom-canvas relative flex min-h-52 items-center justify-center overflow-hidden rounded-[var(--radius-control)] border border-line p-6">
                <span
                  className="pointer-events-none block max-w-full select-none whitespace-nowrap font-semibold tracking-wide"
                  style={{
                    color: 'rgb(128, 128, 128)',
                    opacity: watermarkOpacity,
                    transform: `rotate(${watermarkRotation}deg)`,
                    fontSize: `${Math.min(46, Math.max(16, watermarkFontSize))}px`,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {watermarkText.trim() || '水印文字'}
                </span>
              </div>
              <p className="text-[11px] leading-relaxed text-ink-faint">
                预览为近似效果；导出时每页按实际页面尺寸等比居中旋转。水印采用中性灰，纯 ASCII 使用 Helvetica，中文自动转透明 PNG 贴图。
              </p>
            </PanelSection>

            {pdfItems.length === 0 ? (
              <WorkspaceEmpty
                icon={<FileText size={34} strokeWidth={1.4} />}
                title="添加 PDF 后批量叠加水印"
                hint="每个文件仅需上传一次 · 自动逐页处理 · 多份结果打包 ZIP"
              />
            ) : (
              <PanelSection title="待加水印文件" hint={`${pdfItems.length} 份 · 共 ${totalPdfPages} 页`}>
                <PdfQueue
                  items={pdfItems}
                  onMove={movePdf}
                  onRemove={(id) => setPdfItems((previous) => previous.filter((item) => item.id !== id))}
                />
              </PanelSection>
            )}
          </>
        )}
      </div>
    </ToolLayout>
  );
}
