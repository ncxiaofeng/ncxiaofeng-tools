import { ArrowLeft, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../shared/ui';

export function NotFound() {
  return (
    <div className="mx-auto flex min-h-[70vh] max-w-xl flex-col items-center justify-center px-5 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-[var(--radius-card)] bg-elevated text-ink-faint">
        <Compass size={26} strokeWidth={1.5} />
      </span>
      <span className="mt-6 font-mono text-5xl font-semibold tracking-tight text-ink-faint">404</span>
      <h1 className="mt-4 text-xl font-semibold tracking-tight text-ink">找不到这个工具</h1>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">
        链接可能已经失效，或这个工具尚未上线。回首页看看已经可用的工具吧。
      </p>
      <Link to="/" className="mt-8">
        <Button variant="primary" icon={<ArrowLeft size={16} strokeWidth={1.8} />}>
          返回首页
        </Button>
      </Link>
    </div>
  );
}
