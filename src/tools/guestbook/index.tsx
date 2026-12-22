import { Bug, LayoutGrid, Loader2, MessageCircle, RefreshCw, Send, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { EmptyState } from '../../shared/components/EmptyState';
import { PanelSection } from '../../shared/components/PanelSection';
import { ToolLayout } from '../../shared/components/ToolLayout';
import { Button } from '../../shared/ui/Button';
import { FluidSegmented, type FluidSegmentedOption } from '../../shared/ui/FluidSegmented';

type GuestbookCategory = 'wish' | 'bug' | 'chat';
type FilterValue = 'all' | GuestbookCategory;

const CATEGORY_LABELS: Record<GuestbookCategory, string> = {
  wish: '许愿新工具',
  bug: 'Bug 反馈',
  chat: '随便聊聊',
};

const CATEGORY_ICONS: Record<GuestbookCategory, typeof Sparkles> = {
  wish: Sparkles,
  bug: Bug,
  chat: MessageCircle,
};

const FILTER_OPTIONS: readonly FluidSegmentedOption<FilterValue>[] = [
  { value: 'all', label: '全部' },
  { value: 'wish', label: '许愿新工具' },
  { value: 'bug', label: 'Bug 反馈' },
  { value: 'chat', label: '随便聊聊' },
];

const PAGE_SIZE = 10;
const MAX_CONTENT = 300;
const MAX_NICKNAME = 20;

interface PublicMessage {
  id: number;
  nickname: string;
  category: string;
  content: string;
  createdAt: number;
}

interface GuestbookListResponse {
  items?: PublicMessage[];
  page?: number;
  pageSize?: number;
  total?: number;
  hasMore?: boolean;
}

function isPublicMessage(value: unknown): value is PublicMessage {
  if (!value || typeof value !== 'object') return false;
  const item = value as Partial<PublicMessage>;
  return (
    typeof item.id === 'number' &&
    typeof item.nickname === 'string' &&
    typeof item.category === 'string' &&
    typeof item.content === 'string' &&
    typeof item.createdAt === 'number'
  );
}

function charCount(text: string): number {
  return Array.from(text).length;
}

function categoryLabel(category: string): string {
  if (category === 'wish' || category === 'bug' || category === 'chat') {
    return CATEGORY_LABELS[category];
  }
  return category;
}

function formatMessageTime(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function readApiError(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object') {
    const error = (payload as { error?: unknown }).error;
    if (typeof error === 'string' && error.trim()) return error;
  }
  return fallback;
}

async function safeJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export default function Guestbook() {
  const [filter, setFilter] = useState<FilterValue>('all');
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);
  const [items, setItems] = useState<PublicMessage[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');

  const [nickname, setNickname] = useState('');
  const [formCategory, setFormCategory] = useState<GuestbookCategory>('chat');
  const [content, setContent] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const submittingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setListError('');
    const params = new URLSearchParams({ page: String(page), pageSize: String(PAGE_SIZE) });
    if (filter !== 'all') params.set('category', filter);

    const load = async () => {
      try {
        if (typeof fetch !== 'function') {
          throw new Error('当前环境不支持网络请求');
        }
        const response = await fetch(`/api/guestbook?${params.toString()}`);
        const payload = await safeJson(response);
        if (!response.ok) {
          throw new Error(
            readApiError(
              payload,
              response.status === 404 || response.status === 503
                ? '留言板服务暂未接入（本地预览或 D1 尚未绑定），部署 Cloudflare Pages 后即可使用。'
                : `留言加载失败（HTTP ${response.status}）`,
            ),
          );
        }
        if (cancelled) return;
        const data = payload as GuestbookListResponse | null;
        const nextItems = Array.isArray(data?.items) ? data.items.filter(isPublicMessage) : [];
        setItems(nextItems);
        setTotal(typeof data?.total === 'number' ? data.total : nextItems.length);
        setHasMore(Boolean(data?.hasMore));
      } catch (cause) {
        if (cancelled) return;
        setItems([]);
        setTotal(0);
        setHasMore(false);
        setListError(
          cause instanceof Error
            ? cause.message
            : '留言板服务暂不可用，请稍后重试',
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [filter, page, refreshTick]);

  const refreshList = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const contentLength = charCount(content);

  const submitMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;
    setFormError('');
    setFormSuccess('');

    if (!nickname.trim()) {
      setFormError('请填写昵称（1–20 个字）');
      return;
    }
    if (content.trim().length < 2) {
      setFormError('留言至少需要 2 个字');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const response = await fetch('/api/guestbook', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          nickname: nickname.trim(),
          category: formCategory,
          content,
          website,
        }),
      });
      const payload = await safeJson(response);
      if (!response.ok) {
        throw new Error(
          readApiError(
            payload,
            response.status === 503
              ? '留言板服务暂未接入（本地预览或 D1 尚未绑定），部署 Cloudflare Pages 后即可使用。'
              : response.status === 429
                ? '发得太快啦，请稍后再试'
                : `留言发布失败（HTTP ${response.status}）`,
          ),
        );
      }
      setContent('');
      setFormSuccess('留言已发布，感谢你的反馈！');
      setFilter('all');
      setPage(1);
      refreshList();
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : '留言发布失败，请稍后重试');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const filterOptions = useMemo(() => FILTER_OPTIONS, []);

  return (
    <ToolLayout
      toolId="guestbook"
      title="留言板与新工具许愿池"
      description="许愿新工具、反馈 Bug 或随便聊聊；留言经过内容安全审核与纯文本渲染，支持分类筛选与分页浏览"
      runtime="edge"
      category="daily"
      icon="MessageSquare"
      privacyNote="留言会保存到本站 D1 数据库并公开展示；服务端仅保存 SHA-256 哈希后的 IP 用于防刷，绝不存储明文 IP，请勿填写个人敏感信息。"
      headerActions={
        <Button
          size="sm"
          variant="secondary"
          icon={<RefreshCw size={14} strokeWidth={1.8} className={loading ? 'animate-spin' : ''} />}
          onClick={refreshList}
          disabled={loading}
        >
          刷新
        </Button>
      }
    >
      <form onSubmit={submitMessage} className="flex flex-col gap-5" noValidate>
        <PanelSection title="发表留言" hint={`${contentLength}/${MAX_CONTENT}`}>
          <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
            昵称（1–20 字）
            <input
              value={nickname}
              maxLength={MAX_NICKNAME}
              aria-label="留言昵称"
              placeholder="怎么称呼你？"
              onChange={(event) => setNickname(event.target.value)}
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 text-[13px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
            />
          </label>

          <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
            留言分类
            <select
              value={formCategory}
              aria-label="留言分类"
              onChange={(event) => setFormCategory(event.target.value as GuestbookCategory)}
              className="h-9 rounded-[var(--radius-control)] border border-line bg-elevated px-2 text-[13px] text-ink outline-none transition-natural focus:border-accent"
            >
              {(Object.keys(CATEGORY_LABELS) as GuestbookCategory[]).map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-[11px] text-ink-faint">
            留言内容（2–300 字）
            <textarea
              value={content}
              maxLength={MAX_CONTENT}
              rows={5}
              aria-label="留言内容"
              placeholder="想许愿什么新工具？遇到了什么 Bug？或者只是随便聊聊……"
              onChange={(event) => setContent(event.target.value)}
              className="resize-y rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-2 text-[13px] leading-relaxed text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-accent"
            />
          </label>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-ink-faint">请使用纯文本，勿填写个人敏感信息。</span>
            <span
              className={`font-mono text-[11px] tabular-nums ${
                contentLength >= MAX_CONTENT ? 'text-accent' : 'text-ink-faint'
              }`}
            >
              {contentLength}/{MAX_CONTENT}
            </span>
          </div>

          {/* 蜜罐字段：正常用户不可见，机器人填写后会被服务端拦截。 */}
          <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden="true">
            <label>
              网站
              <input
                name="website"
                tabIndex={-1}
                autoComplete="off"
                value={website}
                onChange={(event) => setWebsite(event.target.value)}
              />
            </label>
          </div>

          {formError && (
            <p role="alert" className="rounded-[var(--radius-control)] border border-accent/30 bg-accent/5 px-2.5 py-2 text-[12px] leading-relaxed text-accent">
              {formError}
            </p>
          )}
          {formSuccess && (
            <p role="status" className="rounded-[var(--radius-control)] border border-line bg-elevated px-2.5 py-2 text-[12px] leading-relaxed text-ink-soft">
              {formSuccess}
            </p>
          )}

          <Button
            type="submit"
            variant="primary"
            size="md"
            icon={
              submitting ? (
                <Loader2 size={15} className="animate-spin" strokeWidth={1.8} />
              ) : (
                <Send size={15} strokeWidth={1.8} />
              )
            }
            disabled={submitting || !nickname.trim() || content.trim().length < 2}
          >
            {submitting ? '发布中…' : '发布留言'}
          </Button>
        </PanelSection>

        <PanelSection title="留言须知" hint="内容安全">
          <ul className="flex flex-col gap-1.5 text-[11px] leading-relaxed text-ink-faint">
            <li>· 留言会经过敏感词、XSS 与多外链刷屏过滤，违规内容将被拦截。</li>
            <li>· 同一网络 60 秒内最多发布 2 条，防止刷屏。</li>
            <li>· IP 仅以 SHA-256 哈希保存用于防刷，不会明文存储或公开展示。</li>
            <li>· 留言以纯文本渲染，不执行任何 HTML 或脚本。</li>
          </ul>
        </PanelSection>
      </form>

      <section className="surface-card flex min-w-0 flex-col gap-3 rounded-[var(--radius-card)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[13px] font-semibold tracking-tight text-ink">全部留言</h2>
          <span className="font-mono text-[11px] tabular-nums text-ink-faint">共 {total} 条</span>
        </div>

        <FluidSegmented
          options={filterOptions}
          value={filter}
          onChange={(value) => {
            setFilter(value);
            setPage(1);
          }}
          layoutId="guestbook-filter"
          ariaLabel="留言分类筛选"
          compact
        />

        {loading && (
          <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-ink-faint">
            <Loader2 size={22} className="animate-spin" strokeWidth={1.7} />
            <p className="text-[12px]">正在加载留言…</p>
          </div>
        )}

        {!loading && listError && (
          <div role="alert" className="rounded-[var(--radius-card)] border border-accent/30 p-4">
            <p className="text-[13px] font-medium text-accent">留言加载失败</p>
            <p className="mt-1 text-[12px] leading-relaxed text-ink-soft">{listError}</p>
            <Button size="sm" className="mt-3" onClick={refreshList}>
              重试
            </Button>
          </div>
        )}

        {!loading && !listError && items.length === 0 && (
          <EmptyState
            compact
            icon={<LayoutGrid size={24} strokeWidth={1.6} />}
            title="这里还没有留言"
            description="成为第一个留言的人，许愿你想要的新工具吧。"
          />
        )}

        {!loading && !listError && items.length > 0 && (
          <ul className="flex flex-col gap-2.5">
            {items.map((item) => {
              const CategoryIcon =
                item.category === 'wish'
                  ? CATEGORY_ICONS.wish
                  : item.category === 'bug'
                    ? CATEGORY_ICONS.bug
                    : CATEGORY_ICONS.chat;
              return (
                <li
                  key={item.id}
                  className="rounded-[var(--radius-card)] border border-line bg-elevated/50 p-3.5"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-pill)] border border-line bg-surface font-mono text-[12px] font-semibold text-ink-soft">
                      {Array.from(item.nickname)[0] ?? '?'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-[12px] font-medium text-ink">
                        <span className="break-all">{item.nickname}</span>
                        <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-line bg-surface px-2 py-0.5 text-[10px] font-normal text-ink-soft">
                          <CategoryIcon size={10} strokeWidth={1.8} />
                          {categoryLabel(item.category)}
                        </span>
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] tabular-nums text-ink-faint">
                        {formatMessageTime(item.createdAt)}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink">
                    {item.content}
                  </p>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={loading || page <= 1}
          >
            上一页
          </Button>
          <span className="font-mono text-[11px] tabular-nums text-ink-faint">
            第 {page} / {totalPages} 页
          </span>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setPage((current) => current + 1)}
            disabled={loading || !hasMore}
          >
            下一页
          </Button>
        </div>
      </section>
    </ToolLayout>
  );
}
