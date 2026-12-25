import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/** 兜底捕获懒加载分包失败（离线/发版切换）或工具运行异常，避免整页白屏。 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || '未知错误' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[FengTools ErrorBoundary]', error, info.componentStack);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center px-5 py-16 text-center">
        <div className="surface-card flex w-full flex-col items-center rounded-[var(--radius-card)] p-6">
          <span className="flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-line bg-elevated text-accent">
            <AlertTriangle size={20} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-ink">页面加载遇到了一点问题</h2>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-soft">
            可能是网络波动或站点刚完成更新导致旧模块不可用，刷新后通常即可恢复。
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] bg-accent px-3.5 text-xs font-medium text-white transition-natural hover:opacity-90"
            >
              <RotateCcw size={13} strokeWidth={1.8} aria-hidden="true" />
              重新加载页面
            </button>
            <Link
              to="/"
              onClick={this.handleReset}
              className="inline-flex h-9 items-center rounded-[var(--radius-control)] border border-line bg-surface px-3.5 text-xs font-medium text-ink-soft transition-natural hover:border-line-strong hover:text-ink"
            >
              返回首页
            </Link>
          </div>
        </div>
      </div>
    );
  }
}
