import { ExternalLink, Flame, Loader2, MessageSquare, RefreshCw, Rss, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EmptyState } from '../../shared/components/EmptyState';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented, type FluidSegmentedOption } from '../../shared/ui/FluidSegmented';
import {
  filterNewsItems,
  formatRelativeTime,
  type HotNewsChannel,
  type HotNewsItem,
} from './engine/news';

const CHANNEL_OPTIONS: readonly FluidSegmentedOption<HotNewsChannel>[] = [
  { value: 'tech', label: '科技热点' },
  { value: 'dev', label: '开发者社区' },
  { value: 'zh', label: '综合精选' },
];

const CHANNEL_HINTS: Record<HotNewsChannel, string> = {
  tech: 'IT之家 + Solidot + Hacker News',
  dev: 'V2EX 热议 + 阮一峰的网络日志',
  zh: '少数派 + 爱范儿精选',
};

interface NewsResponse {
  channel?: string;
  updatedAt?: string;
  items?: HotNewsItem[];
}

function readErrorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object') {
    const error = (payload as { error?: unknown }).error;
    if (typeof error === 'string' && error.trim()) return error;
  }
  return fallback;
}

export default function HotNews() {
  const [channel, setChannel] = useState<HotNewsChannel>('tech');
  const [items, setItems] = useState<HotNewsItem[]>([]);
  const [updatedAt, setUpdatedAt] = useState('');
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const alive = useRef(true);
  const requestId = useRef(0);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const loadNews = useCallback(async (targetChannel: HotNewsChannel, fresh = false) => {
    const seq = ++requestId.current;
    setLoading(true);
    setError('');
    try {
      // 仅手动刷新绕过浏览器与 CDN 缓存；首次加载与频道切换继续走可缓存接口。
      const url = fresh
        ? `/api/news?channel=${targetChannel}&fresh=1&_t=${Date.now()}`
        : `/api/news?channel=${targetChannel}`;
      const response = await fetch(url);
      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }
      if (!response.ok) {
        throw new Error(readErrorMessage(payload, `资讯加载失败（HTTP ${response.status}）`));
      }
      const data = payload as NewsResponse | null;
      if (!alive.current || seq !== requestId.current) return;
      const nextItems = Array.isArray(data?.items) ? data.items.filter(isNewsItem) : [];
      setItems(nextItems);
      setUpdatedAt(typeof data?.updatedAt === 'string' ? data.updatedAt : '');
    } catch (cause) {
      if (!alive.current || seq !== requestId.current) return;
      setItems([]);
      setError(cause instanceof Error ? cause.message : '资讯加载失败，请稍后重试');
    } finally {
      if (alive.current && seq === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNews(channel);
  }, [channel, loadNews]);

  const filteredItems = useMemo(() => filterNewsItems(items, keyword), [items, keyword]);

  return (
    <ToolLayout
      toolId="hot-news"
      title="近期热闻聚合"
      description="科技热点、开发者社区与综合精选三频道聚合，支持一键刷新、关键词本地筛选与安全外链直达原文"
      runtime="edge"
      category="query"
      icon="Newspaper"
      layout="single"
      privacyNote="热闻来自 IT之家、Solidot、Hacker News、V2EX、阮一峰博客、少数派与爱范儿等公开免 Key 资讯源；本站只做纯文本聚合，不跟踪您的阅读行为。"
      headerActions={
        <Button
          size="sm"
          variant="secondary"
          icon={<RefreshCw size={14} strokeWidth={1.8} className={loading ? 'animate-spin' : ''} />}
          onClick={() => void loadNews(channel, true)}
          disabled={loading}
        >
          刷新
        </Button>
      }
    >
      <div className="flex w-full min-w-0 flex-col gap-5">
        <section className="surface-card rounded-[var(--radius-card)] p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="w-full sm:max-w-[340px]">
              <FluidSegmented
                options={CHANNEL_OPTIONS}
                value={channel}
                onChange={(value) => {
                  setChannel(value);
                  setKeyword('');
                }}
                layoutId="hot-news-channel"
                ariaLabel="热闻频道"
                compact
              />
            </div>
            <div className="relative min-w-[220px] flex-1 sm:max-w-md">
              <Search
                size={14}
                strokeWidth={1.8}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint"
              />
              <input
                value={keyword}
                aria-label="筛选热闻关键词"
                placeholder="输入关键词本地筛选，如 AI / Rust / 摄影"
                onChange={(event) => setKeyword(event.target.value)}
                className="h-9 w-full rounded-[var(--radius-control)] border border-line bg-elevated pl-8 pr-2.5 text-[13px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
              />
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-faint">
            <span className="inline-flex items-center gap-1.5">
              <Rss size={13} strokeWidth={1.8} />
              {CHANNEL_HINTS[channel]}
            </span>
            <span>
              共 {filteredItems.length} 条
              {keyword.trim() ? ` / 全部 ${items.length} 条` : ''}
              {updatedAt ? ` · 更新于 ${formatRelativeTime(updatedAt)}` : ''}
            </span>
          </div>
        </section>

        {loading && (
          <div className="surface-card flex min-h-48 flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] p-8 text-ink-faint">
            <Loader2 size={22} className="animate-spin" strokeWidth={1.7} />
            <p className="text-[12px]">正在聚合最新资讯…</p>
          </div>
        )}

        {!loading && error && (
          <div role="alert" className="surface-card rounded-[var(--radius-card)] p-5">
            <p className="text-[13px] font-medium text-accent">资讯加载失败</p>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">{error}</p>
            <Button size="sm" className="mt-3" onClick={() => void loadNews(channel, true)}>
              重试
            </Button>
          </div>
        )}

        {!loading && !error && filteredItems.length === 0 && (
          <EmptyState
            icon={<Rss size={26} strokeWidth={1.6} />}
            title={keyword.trim() ? '没有匹配的热闻' : '暂时没有热闻'}
            description={
              keyword.trim()
                ? '换一个更简短的关键词，或清空筛选查看全部热闻。'
                : '资讯源可能暂时不可用，稍后点击刷新再试。'
            }
            action={
              keyword.trim() ? (
                <Button size="sm" onClick={() => setKeyword('')}>
                  清空筛选
                </Button>
              ) : (
                <Button size="sm" onClick={() => void loadNews(channel, true)}>
                  重新加载
                </Button>
              )
            }
          />
        )}

        {!loading && !error && filteredItems.length > 0 && (
          <ol className="flex flex-col gap-2">
            {filteredItems.map((item, index) => (
              <li
                key={item.id}
                className="surface-card group flex items-start gap-3 rounded-[var(--radius-card)] p-3.5 transition-natural hover:border-line-strong"
              >
                <span className="mt-0.5 w-7 shrink-0 text-right font-mono text-[14px] font-semibold tabular-nums text-ink-faint">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div className="min-w-0 flex-1">
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-start gap-1 text-[14px] font-medium leading-snug text-ink transition-natural hover:text-accent"
                  >
                    <span className="break-words">{item.title}</span>
                    <ExternalLink
                      size={13}
                      strokeWidth={1.8}
                      className="mt-1 shrink-0 text-ink-faint transition-natural group-hover:text-accent"
                    />
                  </a>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-faint">
                    <span className="rounded-[var(--radius-pill)] border border-line bg-elevated px-2 py-0.5">
                      {item.source}
                    </span>
                    {typeof item.score === 'number' && (
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        {channel === 'dev' ? (
                          <MessageSquare size={11} strokeWidth={1.8} />
                        ) : (
                          <Flame size={11} strokeWidth={1.8} />
                        )}
                        {item.score}
                      </span>
                    )}
                    {item.publishedAt && (
                      <span className="tabular-nums">{formatRelativeTime(item.publishedAt)}</span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </div>
    </ToolLayout>
  );
}

function isNewsItem(value: unknown): value is HotNewsItem {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<HotNewsItem>;
  return (
    typeof item.id === 'string' &&
    typeof item.title === 'string' &&
    typeof item.url === 'string' &&
    /^https?:\/\//i.test(item.url) &&
    typeof item.source === 'string'
  );
}
