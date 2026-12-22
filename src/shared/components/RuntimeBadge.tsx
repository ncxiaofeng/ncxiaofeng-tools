import type { ToolRuntime } from '../../registry/types';
import { Badge } from '../ui';

const RUNTIME_CONFIG: Record<ToolRuntime, { label: string; tone: 'neutral' | 'accent' | 'muted' }> = {
  local: { label: '本地运行 · 文件不上传', tone: 'neutral' },
  wasm: { label: 'WASM 本地引擎', tone: 'accent' },
  edge: { label: '边缘接口', tone: 'muted' },
};

export interface RuntimeBadgeProps {
  runtime: ToolRuntime;
  compact?: boolean;
}

export function RuntimeBadge({ runtime, compact = false }: RuntimeBadgeProps) {
  const config = RUNTIME_CONFIG[runtime];
  return (
    <Badge tone={config.tone} dot>
      {compact ? runtime.toUpperCase() : config.label}
    </Badge>
  );
}
