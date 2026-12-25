import { ArrowUpRight, Star } from 'lucide-react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { isReady } from '../registry/tools';
import type { ToolMeta } from '../registry/types';
import { RuntimeBadge } from '../shared/components/RuntimeBadge';
import { pointerGlowLeave, pointerGlowMove } from '../shared/hooks/usePointerGlow';
import { useAppStore } from '../shared/store';
import { Badge, Card } from '../shared/ui';
import { ToolIcon } from '../shared/ui/ToolIcon';

export interface ToolCardProps {
  tool: ToolMeta;
  featured?: boolean;
}

/** 卡片与紧凑行共用的导航、收藏与键盘交互。 */
function useToolInteraction(tool: ToolMeta) {
  const navigate = useNavigate();
  const favorites = useAppStore((state) => state.favorites);
  const toggleFavorite = useAppStore((state) => state.toggleFavorite);
  const favorite = favorites.includes(tool.id);
  const comingSoon = !isReady(tool);

  const open = (event?: MouseEvent<HTMLDivElement>) => {
    const href = `/tool/${tool.id}`;
    if (event && (event.metaKey || event.ctrlKey)) {
      window.open(href, '_blank', 'noopener,noreferrer');
      return;
    }
    navigate(href);
  };
  const onAuxClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.button === 1) {
      event.preventDefault();
      window.open(`/tool/${tool.id}`, '_blank', 'noopener,noreferrer');
    }
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      open();
    }
  };
  const onToggleFavorite = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    toggleFavorite(tool.id);
  };

  return { favorite, comingSoon, open, onAuxClick, onKeyDown, onToggleFavorite };
}

function FavoriteButton({
  toolName,
  favorite,
  onToggle,
  className = '',
}: {
  toolName: string;
  favorite: boolean;
  onToggle: (event: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={favorite ? `取消收藏 ${toolName}` : `收藏 ${toolName}`}
      aria-pressed={favorite}
      onClick={onToggle}
      className={`inline-flex items-center justify-center rounded-[var(--radius-control)] text-ink-faint transition-natural hover:bg-elevated hover:text-ink ${className}`}
    >
      <Star
        size={15}
        strokeWidth={1.8}
        fill={favorite ? 'currentColor' : 'none'}
        className={favorite ? 'text-accent' : ''}
      />
    </button>
  );
}

/** 精炼紧凑的工具卡片：图标 + 两行信息 + 收藏 + 跟手微光。 */
export function ToolCard({ tool, featured = false }: ToolCardProps) {
  const { favorite, comingSoon, open, onAuxClick, onKeyDown, onToggleFavorite } = useToolInteraction(tool);

  return (
    <Card
      interactive
      role="button"
      tabIndex={0}
      aria-label={`打开 ${tool.name}`}
      data-layout="card"
      onClick={open}
      onAuxClick={onAuxClick}
      onKeyDown={onKeyDown}
      onPointerMove={pointerGlowMove}
      onPointerLeave={pointerGlowLeave}
      className={`pointer-glow group flex h-full cursor-pointer flex-col p-3.5 ${comingSoon ? 'opacity-70' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-control)] bg-elevated text-ink transition-natural group-hover:text-accent">
          <ToolIcon name={tool.icon} size={18} />
        </span>
        <FavoriteButton
          toolName={tool.name}
          favorite={favorite}
          onToggle={onToggleFavorite}
          className="h-7 w-7"
        />
      </div>

      <h3 className="mt-2.5 truncate text-[14px] font-semibold tracking-tight text-ink">
        {tool.name}
      </h3>
      <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-ink-soft">{tool.description}</p>

      <div className="mt-auto flex items-center gap-2 pt-3">
        {featured && <Badge tone="accent">旗舰</Badge>}
        {comingSoon ? (
          <Badge tone="muted">规划中</Badge>
        ) : (
          <RuntimeBadge runtime={tool.runtime} compact />
        )}
        <ArrowUpRight
          size={14}
          strokeWidth={1.8}
          className="ml-auto text-ink-faint transition-natural group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent"
        />
      </div>
    </Card>
  );
}

/** 高密度单行条目：1 屏可快速扫过 24+ 工具。 */
export function ToolRow({ tool, featured = false }: ToolCardProps) {
  const { favorite, comingSoon, open, onAuxClick, onKeyDown, onToggleFavorite } = useToolInteraction(tool);

  return (
    <Card
      interactive
      role="button"
      tabIndex={0}
      aria-label={`打开 ${tool.name}`}
      data-layout="row"
      title={`${tool.name} — ${tool.description}`}
      onClick={open}
      onAuxClick={onAuxClick}
      onKeyDown={onKeyDown}
      onPointerMove={pointerGlowMove}
      onPointerLeave={pointerGlowLeave}
      className={`pointer-glow group flex cursor-pointer items-center gap-2.5 px-3 py-2 ${comingSoon ? 'opacity-70' : ''}`}
    >
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-elevated text-ink transition-natural group-hover:text-accent">
        <ToolIcon name={tool.icon} size={15} />
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-1.5">
        <span className="truncate text-[13px] font-medium text-ink">{tool.name}</span>
        {featured && (
          <span className="shrink-0 font-mono text-[10px] tracking-wide text-accent">旗舰</span>
        )}
        {comingSoon && <span className="shrink-0 text-[10px] text-ink-faint">规划中</span>}
      </span>
      <FavoriteButton
        toolName={tool.name}
        favorite={favorite}
        onToggle={onToggleFavorite}
        className="h-6 w-6 shrink-0"
      />
      <ArrowUpRight
        size={13}
        strokeWidth={1.8}
        className="shrink-0 text-ink-faint transition-natural group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent"
      />
    </Card>
  );
}
