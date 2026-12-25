import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { getToolById } from '../registry/tools';
import { ErrorBoundary } from '../shared/components/ErrorBoundary';
import { useAppStore } from '../shared/store';
import { NotFound } from './NotFound';

function ToolSkeleton() {
  return (
    <div className="mx-auto w-full max-w-4xl animate-pulse">
      <div className="surface-card h-64 rounded-[var(--radius-card)]" />
      <div className="mt-4 h-3 w-1/3 rounded bg-elevated" />
      <div className="mt-3 h-3 w-1/2 rounded bg-elevated" />
    </div>
  );
}

/**
 * 平滑替换占位条目后的兼容路由别名（旧路由 / 规范目录名 → 注册表 ID）。
 * WP-3：qrcode-studio；WP-4：规范目录名 json-studio 与既有 json-tool ID 双向兼容。
 */
const TOOL_ALIASES: Readonly<Record<string, string>> = {
  'qrcode-studio': 'qr-tool',
  'json-studio': 'json-tool',
};

/** /tool/:id —— 工具级 lazy 加载 + 最近使用记录 + 未知 id 优雅回退。 */
export function ToolPage() {
  const { id } = useParams<{ id: string }>();
  const tool = getToolById(id ? (TOOL_ALIASES[id] ?? id) : undefined);
  const addRecentTool = useAppStore((state) => state.addRecentTool);

  useEffect(() => {
    if (tool) addRecentTool(tool.id);
  }, [tool, addRecentTool]);

  const LazyTool = useMemo(() => (tool ? lazy(tool.loader) : null), [tool]);

  if (!tool || !LazyTool) return <NotFound />;

  return (
    <ErrorBoundary resetKey={tool.id}>
      <Suspense fallback={<ToolSkeleton />}>
        <LazyTool />
      </Suspense>
    </ErrorBoundary>
  );
}
