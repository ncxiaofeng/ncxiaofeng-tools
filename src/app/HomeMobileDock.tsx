import { MessageSquare, Newspaper, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { GuestbookPanel, HotNewsPanel } from './HomeRightRail';

export type HomeMobilePanel = 'news' | 'guestbook';

export interface HomeMobileDockProps {
  openPanel: HomeMobilePanel | null;
  onOpenPanelChange: (panel: HomeMobilePanel | null) => void;
}

const DOCK_BUTTON =
  'glass inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-pill)] border border-line text-ink shadow-[var(--rim-light),var(--shadow-panel)] transition-natural hover:border-line-strong hover:text-accent active:scale-95';

/** 窄屏右下角竖向悬浮按钮与对应弹层；内容组件与桌面右侧边栏完全共用。 */
export function HomeMobileDock({ openPanel, onOpenPanelChange }: HomeMobileDockProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (!openPanel) return;
    closeButtonRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // 视口放大到 lg 以上时收起弹层，保证桌面三栏模式恢复。
    if (typeof window.matchMedia === 'function') {
      const desktop = window.matchMedia('(min-width: 1024px)');
      if (desktop.matches) {
        document.body.style.overflow = prevOverflow;
        onOpenPanelChange(null);
        return;
      }
      const onChange = (event: MediaQueryListEvent) => {
        if (event.matches) onOpenPanelChange(null);
      };
      desktop.addEventListener?.('change', onChange);
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        onOpenPanelChange(null);
      };
      window.addEventListener('keydown', onKeyDown);
      return () => {
        desktop.removeEventListener?.('change', onChange);
        window.removeEventListener('keydown', onKeyDown);
        document.body.style.overflow = prevOverflow;
      };
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onOpenPanelChange(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [openPanel, onOpenPanelChange]);

  const isNews = openPanel === 'news';
  const dialogLabel = isNews ? '近期热闻' : '留言许愿';

  return (
    <>
      <div className="fixed right-4 bottom-4 z-40 flex flex-col gap-2.5 lg:hidden">
        <button
          type="button"
          aria-label="热闻"
          title="近期热闻"
          aria-haspopup="dialog"
          aria-expanded={openPanel === 'news'}
          onClick={() => onOpenPanelChange('news')}
          className={DOCK_BUTTON}
        >
          <Newspaper size={19} strokeWidth={1.8} aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="留言"
          title="留言许愿"
          aria-haspopup="dialog"
          aria-expanded={openPanel === 'guestbook'}
          onClick={() => onOpenPanelChange('guestbook')}
          className={DOCK_BUTTON}
        >
          <MessageSquare size={19} strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>

      {openPanel && (
        <div
          data-home-mobile-overlay=""
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/35 p-3 backdrop-blur-[2px] lg:hidden"
          onClick={(event) => {
            if (event.target === event.currentTarget) onOpenPanelChange(null);
          }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onOpenPanelChange(null);
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={dialogLabel}
            initial={reduced ? false : { opacity: 0, y: 20, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={reduced ? { duration: 0 } : { type: 'spring', stiffness: 440, damping: 32 }}
            className="glass flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-[var(--radius-modal)] border border-line shadow-[var(--rim-light),var(--shadow-popover)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
              <span className="flex items-center gap-1.5 text-[12px] font-semibold tracking-tight text-ink">
                {isNews ? (
                  <Newspaper size={14} strokeWidth={1.8} aria-hidden="true" />
                ) : (
                  <MessageSquare size={14} strokeWidth={1.8} aria-hidden="true" />
                )}
                {isNews ? '热闻' : '留言'}
              </span>
              <button
                ref={closeButtonRef}
                type="button"
                aria-label={isNews ? '关闭热闻面板' : '关闭留言面板'}
                onClick={() => onOpenPanelChange(null)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-ink-faint transition-natural hover:bg-elevated hover:text-ink"
              >
                <X size={16} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-3.5">
              {isNews ? <HotNewsPanel /> : <GuestbookPanel />}
            </div>
          </motion.div>
        </div>
      )}
    </>
  );
}
