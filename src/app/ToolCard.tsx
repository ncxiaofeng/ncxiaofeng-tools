import { ArrowUpRight, Star } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { ToolMeta } from '../registry/types';
import { RuntimeBadge } from '../shared/components/RuntimeBadge';
import { useAppStore } from '../shared/store';
import { Badge, Card } from '../shared/ui';
import { ToolIcon } from '../shared/ui/ToolIcon';

export interface ToolCardProps {
  tool: ToolMeta;
  featured?: boolean;
}

export function ToolCard({ tool, featured = false }: ToolCardProps) {
  const navigate = useNavigate();
  const favorites = useAppStore((state) => state.favorites);
  const toggleFavorite = useAppStore((state) => state.toggleFavorite);
  const favorite = favorites.includes(tool.id);
  const comingSoon = (tool.status ?? 'ready') === 'coming-soon';

  const open = () => navigate(`/tool/${tool.id}`);

  return (
    <Card
      interactive
      role="button"
      tabIndex={0}
      aria-label={`打开 ${tool.name}`}
      onClick={open}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      }}
      className="group flex h-full min-h-[180px] cursor-pointer flex-col p-5"
    >
      <div className="flex items-start justify-between">
        <span className="flex h-10 w-10 items-center justify-center rounded-[var(--radius-control)] bg-elevated text-ink transition-natural group-hover:text-accent">
          <ToolIcon name={tool.icon} size={20} />
        </span>
        <button
          type="button"
          aria-label={favorite ? `取消收藏 ${tool.name}` : `收藏 ${tool.name}`}
          aria-pressed={favorite}
          onClick={(event) => {
            event.stopPropagation();
            toggleFavorite(tool.id);
          }}
          className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--radius-control)] text-ink-faint transition-natural hover:bg-elevated hover:text-ink"
        >
          <Star
            size={16}
            strokeWidth={1.8}
            fill={favorite ? 'currentColor' : 'none'}
            className={favorite ? 'text-accent' : ''}
          />
        </button>
      </div>

      <h3 className="mt-4 text-[15px] font-semibold tracking-tight text-ink">{tool.name}</h3>
      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-ink-soft">{tool.description}</p>

      <div className="mt-auto flex items-center gap-2 pt-5">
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
