import { Download, Printer, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { usePersistentState } from '../../shared/hooks/usePersistentState';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented } from '../../shared/ui/FluidSegmented';
import { downloadBlob } from '../../shared/utils/image';
import {
  DEFAULT_PARKING_CONFIG,
  PARKING_CARD_HEIGHT,
  PARKING_CARD_STORAGE_KEY,
  PARKING_CARD_WIDTH,
  PARKING_STYLES,
  PARKING_STYLE_MAP,
  renderParkingCard,
  sanitizeParkingConfig,
  type ParkingConfig,
  type ParkingCardStyleId,
} from './engine/parking';

const FALLBACK: ParkingConfig = DEFAULT_PARKING_CONFIG;
const STYLE_OPTIONS = PARKING_STYLES.map((style) => ({ value: style.id, label: style.name }));

function safeFilenamePart(value: string): string {
  const cleaned = value.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '').slice(0, 18);
  return cleaned || '爱车';
}

export default function ParkingCard() {
  const [config, setConfig] = usePersistentState<ParkingConfig>(
    PARKING_CARD_STORAGE_KEY,
    FALLBACK,
    sanitizeParkingConfig,
  );
  const [printNote, setPrintNote] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeStyle = PARKING_STYLE_MAP[config.style] ?? PARKING_STYLE_MAP['dark-luxury'];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderParkingCard(canvas, config);
  }, [config]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const filename = `挪车立牌-${safeFilenamePart(config.plate)}.png`;
    try {
      canvas.toBlob((blob) => {
        if (blob) {
          downloadBlob(blob, filename);
        } else {
          setPrintNote('PNG 生成失败，请尝试刷新页面或更换浏览器。');
        }
      }, 'image/png');
    } catch {
      setPrintNote('当前环境无法导出 PNG，请检查浏览器是否禁用了 Canvas。');
    }
  };

  const handlePrint = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let dataUrl = '';
    try {
      dataUrl = canvas.toDataURL('image/png');
    } catch {
      setPrintNote('当前环境无法生成打印图像。');
      return;
    }

    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.position = 'fixed';
    frame.style.right = '0';
    frame.style.bottom = '0';
    frame.style.width = '0';
    frame.style.height = '0';
    frame.style.border = '0';
    document.body.appendChild(frame);

    const doc = frame.contentDocument;
    const win = frame.contentWindow;
    if (!doc || !win) {
      frame.remove();
      setPrintNote('当前环境无法打开打印预览。');
      return;
    }

    try {
      doc.open();
      doc.write(
        '<!doctype html><html><head><meta charset="utf-8"><title>临时挪车立牌</title>' +
          '<style>@page{size:auto;margin:10mm}html,body{margin:0;padding:0;height:100%;display:flex;align-items:center;justify-content:center;background:#fff}img{max-width:100%;max-height:100vh;object-fit:contain}</style>' +
          `</head><body><img id="parking-print-image" alt="临时挪车立牌" src="${dataUrl}" /></body></html>`,
      );
      doc.close();
    } catch {
      frame.remove();
      setPrintNote('当前环境无法写入打印预览。');
      return;
    }

    const image = doc.getElementById('parking-print-image') as HTMLImageElement | null;
    const cleanup = () => window.setTimeout(() => frame.remove(), 1500);
    const openPrint = () => {
      try {
        win.focus();
        win.print();
      } catch {
        setPrintNote('打印对话框被浏览器拦截，请允许弹出窗口后重试。');
      } finally {
        cleanup();
      }
    };
    if (!image) {
      frame.remove();
      return;
    }
    image.onload = openPrint;
    if (image.complete) openPrint();
  };

  return (
    <ToolLayout
      toolId="parking-card"
      title="临时挪车立牌生成"
      description="输入手机号、车牌号与礼貌标语，三套高审美立牌风格，Canvas 实时生成 1440×1920 高清 PNG 与一键打印"
      runtime="local"
      category="daily"
      icon="Car"
      headerActions={
        <div className="flex items-center gap-2">
          <Button size="sm" icon={<Download size={14} />} onClick={handleDownload}>
            下载 PNG
          </Button>
          <Button size="sm" icon={<Printer size={14} />} onClick={handlePrint}>
            打印
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <PanelSection title="立牌内容">
          <label className="flex flex-col gap-1.5 text-[11px] text-ink-faint">
            手机号
            <input
              value={config.phone}
              onChange={(event) => setConfig({ ...config, phone: event.target.value.slice(0, 30) })}
              maxLength={30}
              inputMode="tel"
              placeholder="例如：138 0013 8000"
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 font-mono text-[13px] tabular-nums text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[11px] text-ink-faint">
            车牌号
            <input
              value={config.plate}
              onChange={(event) =>
                setConfig({ ...config, plate: event.target.value.toUpperCase().slice(0, 16) })
              }
              maxLength={16}
              placeholder="例如：京A·12345"
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-[13px] font-semibold tracking-wide text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-[11px] text-ink-faint">
            礼貌标语
            <textarea
              value={config.slogan}
              onChange={(event) => setConfig({ ...config, slogan: event.target.value.slice(0, 80) })}
              maxLength={80}
              rows={3}
              placeholder="临时停车，请多多包涵；如需挪车，请电话联系。"
              className="resize-y rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-1.5 text-[13px] leading-relaxed text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
            />
            <span className="text-right font-mono text-[10px] tabular-nums text-ink-faint">
              {config.slogan.length}/80
            </span>
          </label>
          <Button
            size="sm"
            variant="ghost"
            icon={<RotateCcw size={13} />}
            onClick={() => setConfig({ ...DEFAULT_PARKING_CONFIG })}
          >
            恢复示例内容
          </Button>
        </PanelSection>

        <PanelSection title="立牌风格" hint={activeStyle.name}>
          <FluidSegmented
            layoutId="parking-card-style"
            ariaLabel="立牌风格"
            options={STYLE_OPTIONS}
            value={config.style}
            onChange={(style: ParkingCardStyleId) => setConfig({ ...config, style })}
            compact
          />
          <p className="text-[11px] leading-relaxed text-ink-faint">{activeStyle.description}</p>
          <p className="text-[11px] leading-relaxed text-ink-faint">
            三套风格均为 1440 × 1920 竖版高清画布，文字自动适配宽度，过长标语会折行并截断为最多三行。
          </p>
        </PanelSection>
      </div>

      <div className="flex min-w-0 flex-col items-center gap-3">
        <section className="surface-card w-full rounded-[var(--radius-card)] p-3 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
            <h2 className="text-[13px] font-semibold text-ink">实时预览</h2>
            <span className="font-mono text-[10px] tabular-nums text-ink-faint">
              {PARKING_CARD_WIDTH} × {PARKING_CARD_HEIGHT} · PNG
            </span>
          </div>
          <div className="flex justify-center rounded-[var(--radius-control)] bg-elevated p-3">
            <canvas
              ref={canvasRef}
              width={PARKING_CARD_WIDTH}
              height={PARKING_CARD_HEIGHT}
              aria-label="临时挪车立牌实时预览"
              className="h-auto w-full max-w-[440px] rounded-[10px] shadow-[var(--shadow-panel)]"
            />
          </div>
        </section>
        {printNote && (
          <p role="status" className="text-center text-[11px] leading-relaxed text-accent">
            {printNote}
          </p>
        )}
        <p className="max-w-[560px] text-center text-[11px] leading-relaxed text-ink-faint">
          Canvas 在浏览器本地实时绘制，手机号、车牌号与标语不会上传至任何服务器。打印时会新建独立打印页，
          10mm 页边距、图片等比缩放；下载的 PNG 可直接发送或插入文档。
        </p>
      </div>
    </ToolLayout>
  );
}
