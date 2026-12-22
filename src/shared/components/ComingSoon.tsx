import { ArrowLeft, Construction } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { getToolById } from '../../registry/tools';
import { Badge, Button } from '../ui';
import { ToolLayout } from './ToolLayout';

/** 路线图工具的统一占位页：明确标注规划中，不虚报任何已实现能力。 */
export default function ComingSoon() {
  const { id } = useParams<{ id: string }>();
  const tool = getToolById(id);
  const title = tool?.name ?? '规划中的工具';

  return (
    <ToolLayout
      toolId={id ?? 'unknown'}
      title={title}
      description={tool?.description ?? '这个工具正在规划中。'}
      runtime={tool?.runtime ?? 'local'}
      category={tool?.category}
      icon={tool?.icon}
      layout="single"
    >
      <div className="surface-card flex flex-col items-center rounded-[var(--radius-card)] px-8 py-16 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-[var(--radius-card)] bg-elevated text-ink-soft">
          <Construction size={25} strokeWidth={1.6} />
        </span>
        <Badge tone="muted" className="mt-6">
          规划中 · COMING SOON
        </Badge>
        <h2 className="mt-5 text-xl font-semibold tracking-tight text-ink">这个工具还在路上</h2>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-ink-soft">
          我们尚未实现这个工具，此页仅用于展示产品路线图。你可以先试试已经上线的「EXIF 摄影外框水印」，
          或回到首页浏览全部工具。
        </p>
        <Link to="/" className="mt-8">
          <Button icon={<ArrowLeft size={16} strokeWidth={1.8} />}>返回首页</Button>
        </Link>
      </div>
    </ToolLayout>
  );
}
