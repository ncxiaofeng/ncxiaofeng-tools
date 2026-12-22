import { GripVertical } from 'lucide-react';
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

export interface ImageCompareProps {
  beforeSrc: string;
  afterSrc: string;
  beforeLabel?: string;
  afterLabel?: string;
  /** 分割线初始百分比（0–100）。 */
  initialPosition?: number;
  className?: string;
}

/** 可复用左右拖拽图片对比组件：支持鼠标/触控拖拽、键盘左右微调与原图/结果胶囊标签。 */
export function ImageCompare({
  beforeSrc,
  afterSrc,
  beforeLabel = '原图',
  afterLabel = '结果',
  initialPosition = 50,
  className = '',
}: ImageCompareProps) {
  const [position, setPosition] = useState(() => Math.min(100, Math.max(0, initialPosition)));
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const updateFromClientX = useCallback((clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const ratio = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.min(100, Math.max(0, ratio)));
  }, []);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateFromClientX(event.clientX);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    updateFromClientX(event.clientX);
  };

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    dragging.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 10 : 2;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setPosition((prev) => Math.max(0, prev - step));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setPosition((prev) => Math.min(100, prev + step));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setPosition(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setPosition(100);
    }
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      className={`darkroom-canvas relative flex min-h-72 touch-none select-none items-center justify-center overflow-hidden rounded-[var(--radius-card)] border border-line ${className}`}
    >
      <div className="relative inline-flex max-h-[62vh] max-w-full items-center justify-center">
        <img
          src={beforeSrc}
          alt={beforeLabel}
          draggable={false}
          className="block max-h-[62vh] max-w-full object-contain"
        />
        <img
          src={afterSrc}
          alt={afterLabel}
          draggable={false}
          className="pointer-events-none absolute inset-0 h-full w-full object-contain"
          style={{ clipPath: `inset(0 ${100 - position}% 0 0)` }}
        />
      </div>

      <span className="glass pointer-events-none absolute left-3 top-3 rounded-[var(--radius-pill)] border border-line px-2.5 py-1 font-mono text-[11px] text-ink">
        {beforeLabel}
      </span>
      <span className="glass pointer-events-none absolute right-3 top-3 rounded-[var(--radius-pill)] border border-line px-2.5 py-1 font-mono text-[11px] text-ink">
        {afterLabel}
      </span>

      <div
        role="slider"
        tabIndex={0}
        aria-label="原图与结果对比"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(position)}
        onKeyDown={onKeyDown}
        className="absolute inset-y-0 z-10 flex w-8 -translate-x-1/2 cursor-ew-resize items-center justify-center focus:outline-none"
        style={{ left: `${position}%` }}
      >
        <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-[var(--frame-ink)]/85 shadow-sm" />
        <span className="relative flex h-8 w-8 items-center justify-center rounded-full border border-line-strong bg-surface text-ink shadow-[var(--rim-light)]">
          <GripVertical size={15} strokeWidth={1.8} />
        </span>
      </div>
    </div>
  );
}
