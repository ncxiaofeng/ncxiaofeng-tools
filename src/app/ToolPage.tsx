import { lazy, Suspense, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { getToolById } from '../registry/tools';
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

/** /tool/:id —— 工具级 lazy 加载 + 最近使用记录 + 未知 id 优雅回退。 */
export function ToolPage() {
  const { id } = useParams<{ id: string }>();
  const tool = getToolById(id);
  const addRecentTool = useAppStore((state) => state.addRecentTool);

  useEffect(() => {
    if (tool) addRecentTool(tool.id);
  }, [tool, addRecentTool]);

  const LazyTool = useMemo(() => (tool ? lazy(tool.loader) : null), [tool]);

  if (!tool || !LazyTool) return <NotFound />;

  return (
    <Suspense fallback={<ToolSkeleton />}>
      <LazyTool />
    </Suspense>
  );
}
