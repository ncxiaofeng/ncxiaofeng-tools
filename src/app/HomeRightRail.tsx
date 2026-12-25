import {
  ExternalLink,
  Loader2,
  MessageSquare,
  Newspaper,
  RefreshCw,
  Send,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../shared/ui/Button';
import type { HotNewsChannel, HotNewsItem } from '../tools/hot-news/engine/news';

const NEWS_LIMIT = 6;
const NEWS_CHANNELS: readonly { value: HotNewsChannel; label: string }[] = [
  { value: 'tech', label: '科技' },
  { value: 'dev', label: '开发' },
  { value: 'zh', label: '精选' },
];

type GuestbookCategory = 'wish' | 'bug' | 'chat';

const GUESTBOOK_CATEGORY_LABELS: Record<GuestbookCategory, string> = {
  wish: '许愿新工具',
  bug: 'Bug 反馈',
  chat: '随便聊聊',
};

const GUESTBOOK_PAGE_SIZE = 4;
const MAX_CONTENT = 300;
const MAX_NICKNAME = 20;
const DEFAULT_NICKNAME = '匿名访客';

interface PublicMessage {
  id: number;
  nickname: string;
  category: string;
  content: string;
  createdAt: number;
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

function isHotNewsItem(value: unknown): value is HotNewsItem {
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
    return GUESTBOOK_CATEGORY_LABELS[category];
  }
  return category;
}

function formatMessageTime(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 近期热闻小格子内容：桌面右侧与移动端弹层共用的同一组件。 */
export function HotNewsPanel() {
  const [channel, setChannel] = useState<HotNewsChannel>('tech');
  const [items, setItems] = useState<HotNewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const alive = useRef(true);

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
      if (typeof fetch !== 'function') throw new Error('fetch unavailable');
      // 手动刷新必须带 fresh=1 与时间戳，绕过浏览器和 CDN 缓存；首次加载/切换频道继续走缓存。
      const url = fresh
        ? `/api/news?channel=${targetChannel}&fresh=1&_t=${Date.now()}`
        : `/api/news?channel=${targetChannel}`;
      const response = await fetch(url);
      const payload = await safeJson(response);
      if (!response.ok) {
        throw new Error(readApiError(payload, '热闻加载失败'));
      }
      if (!alive.current || seq !== requestId.current) return;
      const data = payload as { items?: unknown } | null;
      setItems(Array.isArray(data?.items) ? data.items.filter(isHotNewsItem) : []);
    } catch {
      if (!alive.current || seq !== requestId.current) return;
      setItems([]);
      setError('热闻暂时不可用，稍后再试');
    } finally {
      if (alive.current && seq === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNews(channel);
  }, [channel, loadNews]);

  const visibleItems = items.slice(0, NEWS_LIMIT);

  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold tracking-tight text-ink">
          <Newspaper size={14} strokeWidth={1.8} aria-hidden="true" className="text-ink-soft" />
          近期热闻
        </h2>
        <button
          type="button"
          aria-label="刷新热闻"
          title="刷新热闻（绕过缓存）"
          onClick={() => void loadNews(channel, true)}
          disabled={loading}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface text-ink-soft shadow-[var(--rim-light)] transition-natural hover:border-line-strong hover:text-ink disabled:pointer-events-none disabled:opacity-50"
        >
          <RefreshCw
            size={13}
            strokeWidth={1.8}
            aria-hidden="true"
            className={loading ? 'animate-spin' : ''}
          />
        </button>
      </div>

      <div
        role="group"
        aria-label="热闻频道"
        className="flex items-center gap-0.5 rounded-[var(--radius-pill)] border border-line bg-elevated p-0.5"
      >
        {NEWS_CHANNELS.map((option) => {
          const active = option.value === channel;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => setChannel(option.value)}
              className={`flex-1 rounded-[var(--radius-pill)] px-2 py-1 text-[11px] font-medium transition-natural ${
                active
                  ? 'border border-line-strong/80 bg-surface text-ink shadow-[var(--rim-light)]'
                  : 'border border-transparent text-ink-soft hover:text-ink'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {loading && (
        <div className="flex items-center gap-2 py-2 text-[11px] text-ink-faint">
          <Loader2 size={13} strokeWidth={1.8} aria-hidden="true" className="animate-spin" />
          正在聚合热闻…
        </div>
      )}

      {!loading && error && <p className="py-2 text-[11px] leading-relaxed text-ink-faint">{error}</p>}

      {!loading && !error && visibleItems.length === 0 && (
        <p className="py-2 text-[11px] leading-relaxed text-ink-faint">
          暂时没有热闻，稍后刷新试试。
        </p>
      )}

      {!loading && !error && visibleItems.length > 0 && (
        <ol className="flex flex-col gap-0.5">
          {visibleItems.map((item, index) => (
            <li key={item.id}>
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-start gap-2 rounded-[var(--radius-control)] px-1.5 py-1.5 transition-natural hover:bg-elevated"
              >
                <span className="mt-px w-4 shrink-0 text-right font-mono text-[10px] leading-[1.45] tabular-nums text-ink-faint">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block text-[12px] font-medium leading-snug text-ink transition-natural group-hover:text-accent">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block truncate text-[10.5px] leading-snug text-ink-faint">
                    {item.source}
                  </span>
                </span>
                <ExternalLink
                  size={11}
                  strokeWidth={1.8}
                  aria-hidden="true"
                  className="mt-1 shrink-0 text-ink-faint transition-natural group-hover:text-accent"
                />
              </a>
            </li>
          ))}
        </ol>
      )}

      <Link
        to="/tool/hot-news"
        className="flex items-center justify-between border-t border-line pt-2.5 text-[11.5px] font-medium text-ink-soft transition-natural hover:text-accent"
      >
        完整热闻 →
      </Link>
    </div>
  );
}

/** 留言许愿小格子内容：纯文本 JSX 渲染，桌面右侧与移动端弹层共用。 */
export function GuestbookPanel() {
  const [items, setItems] = useState<PublicMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const [nickname, setNickname] = useState('');
  const [category, setCategory] = useState<GuestbookCategory>('chat');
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

    const load = async () => {
      try {
        if (typeof fetch !== 'function') throw new Error('fetch unavailable');
        const response = await fetch(
          `/api/guestbook?page=1&pageSize=${GUESTBOOK_PAGE_SIZE}`,
        );
        const payload = await safeJson(response);
        if (!response.ok) {
          throw new Error(readApiError(payload, `留言加载失败（HTTP ${response.status}）`));
        }
        if (cancelled) return;
        const data = payload as { items?: unknown } | null;
        setItems(
          Array.isArray(data?.items)
            ? data.items.filter(isPublicMessage).slice(0, GUESTBOOK_PAGE_SIZE)
            : [],
        );
      } catch (cause) {
        if (cancelled) return;
        setItems([]);
        setListError(
          cause instanceof Error && cause.message && cause.message !== 'fetch unavailable'
            ? cause.message
            : '留言暂时不可用，稍后再试',
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  const contentLength = charCount(content);

  const submitMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current) return;
    setFormError('');
    setFormSuccess('');

    const trimmedNickname = nickname.trim();
    const trimmedContent = content.trim();
    if (charCount(trimmedContent) < 2) {
      setFormError('留言至少需要 2 个字');
      return;
    }
    if (charCount(trimmedNickname) > MAX_NICKNAME) {
      setFormError('昵称最多 20 个字');
      return;
    }
    if (charCount(trimmedContent) > MAX_CONTENT) {
      setFormError('留言最多 300 个字');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      if (typeof fetch !== 'function') throw new Error('当前环境不支持网络请求');
      const response = await fetch('/api/guestbook', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          // 昵称可选：留空时用匿名昵称满足服务端的 1–20 字要求。
          nickname: trimmedNickname || DEFAULT_NICKNAME,
          category,
          content,
          website,
        }),
      });
      const payload = await safeJson(response);
      if (!response.ok) {
        // 服务端防敏感拦截 / 限流提示原样展示，不追加前缀或改写文案。
        throw new Error(
          readApiError(
            payload,
            response.status === 429
              ? '发得太快啦，请稍后再试'
              : response.status === 503
                ? '留言板服务暂未接入（D1 数据库未绑定），请稍后再试'
                : `留言发布失败（HTTP ${response.status}）`,
          ),
        );
      }
      setContent('');
      setFormSuccess('留言已发布，感谢你的留言！');
      setRefreshTick((tick) => tick + 1);
    } catch (cause) {
      setFormError(cause instanceof Error ? cause.message : '留言发布失败，请稍后重试');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-[13px] font-semibold tracking-tight text-ink">
          <MessageSquare size={14} strokeWidth={1.8} aria-hidden="true" className="text-ink-soft" />
          留言许愿
        </h2>
        <span className="font-mono text-[10px] tabular-nums text-ink-faint">最新</span>
      </div>

      {loading && (
        <div className="flex items-center gap-2 py-2 text-[11px] text-ink-faint">
          <Loader2 size={13} strokeWidth={1.8} aria-hidden="true" className="animate-spin" />
          正在加载留言…
        </div>
      )}

      {!loading && listError && (
        <p className="rounded-[var(--radius-control)] border border-line bg-elevated/60 px-2.5 py-2 text-[11px] leading-relaxed text-ink-soft">
          {listError}
        </p>
      )}

      {!loading && !listError && items.length === 0 && (
        <p className="py-2 text-[11px] leading-relaxed text-ink-faint">还没有留言，来许个愿吧。</p>
      )}

      {!loading && !listError && items.length > 0 && (
        <ul className="flex flex-col divide-y divide-[var(--border-subtle)]">
          {items.map((item) => (
            <li key={item.id} className="py-2 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <span className="min-w-0 max-w-full truncate text-[11.5px] font-medium text-ink">
                  {item.nickname}
                </span>
                <span className="shrink-0 rounded-[var(--radius-pill)] border border-line bg-elevated px-1.5 py-px text-[9.5px] leading-[1.4] text-ink-soft">
                  {categoryLabel(item.category)}
                </span>
                <span className="ml-auto shrink-0 font-mono text-[9.5px] tabular-nums text-ink-faint">
                  {formatMessageTime(item.createdAt)}
                </span>
              </div>
              {/* 留言一律按纯文本节点渲染，不解释任何 HTML 或脚本。 */}
              <p className="mt-1 whitespace-pre-wrap break-words text-[12px] leading-relaxed text-ink">
                {item.content}
              </p>
            </li>
          ))}
        </ul>
      )}

      <form
        onSubmit={submitMessage}
        noValidate
        className="flex flex-col gap-2 rounded-[var(--radius-control)] border border-line bg-elevated/50 p-2.5"
      >
        <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-ink-soft">
          <Send size={12} strokeWidth={1.8} aria-hidden="true" />
          快速留言
        </p>

        <div className="grid grid-cols-2 gap-1.5">
          <label className="flex min-w-0 flex-col gap-1 text-[10px] text-ink-faint">
            昵称（可选）
            <input
              value={nickname}
              maxLength={MAX_NICKNAME}
              aria-label="留言昵称"
              placeholder="匿名访客"
              autoComplete="off"
              onChange={(event) => setNickname(event.target.value)}
              className="h-8 w-full rounded-[var(--radius-control)] border border-line bg-surface px-2 text-[12px] text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-line-strong"
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1 text-[10px] text-ink-faint">
            分类
            <select
              value={category}
              aria-label="留言分类"
              onChange={(event) => setCategory(event.target.value as GuestbookCategory)}
              className="h-8 w-full rounded-[var(--radius-control)] border border-line bg-surface px-1.5 text-[12px] text-ink outline-none transition-natural focus:border-line-strong"
            >
              {(Object.keys(GUESTBOOK_CATEGORY_LABELS) as GuestbookCategory[]).map((value) => (
                <option key={value} value={value}>
                  {GUESTBOOK_CATEGORY_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="flex flex-col gap-1 text-[10px] text-ink-faint">
          内容
          <textarea
            value={content}
            maxLength={MAX_CONTENT}
            rows={2}
            aria-label="留言内容"
            placeholder="许愿新工具、反馈 Bug，或随便聊聊…"
            onChange={(event) => setContent(event.target.value)}
            className="resize-y rounded-[var(--radius-control)] border border-line bg-surface px-2 py-1.5 text-[12px] leading-relaxed text-ink outline-none transition-natural placeholder:text-ink-faint focus:border-line-strong"
          />
        </label>

        <div className="flex items-center justify-between gap-2">
          <span
            className={`font-mono text-[10px] tabular-nums ${
              contentLength >= MAX_CONTENT ? 'text-accent' : 'text-ink-faint'
            }`}
          >
            {contentLength}/{MAX_CONTENT}
          </span>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            icon={
              submitting ? (
                <Loader2 size={13} strokeWidth={1.8} aria-hidden="true" className="animate-spin" />
              ) : (
                <Send size={13} strokeWidth={1.8} aria-hidden="true" />
              )
            }
            disabled={submitting || content.trim().length < 2}
          >
            {submitting ? '发布中…' : '发布留言'}
          </Button>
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
          <p
            role="alert"
            className="rounded-[var(--radius-control)] border border-accent/30 bg-accent-soft px-2 py-1.5 text-[11px] leading-relaxed text-accent"
          >
            {formError}
          </p>
        )}
        {formSuccess && (
          <p
            role="status"
            className="rounded-[var(--radius-control)] border border-line bg-surface px-2 py-1.5 text-[11px] leading-relaxed text-ink-soft"
          >
            {formSuccess}
          </p>
        )}
      </form>

      <Link
        to="/tool/guestbook"
        className="flex items-center justify-between border-t border-line pt-2.5 text-[11.5px] font-medium text-ink-soft transition-natural hover:text-accent"
      >
        完整留言板 →
      </Link>
    </div>
  );
}

/** 宽屏右侧粘性边栏：近期热闻 + 留言许愿两个独立小格子（窄屏不挂载子面板，避免隐藏态重复拉取接口）。 */
export function HomeRightRail() {
  const [isNarrow, setIsNarrow] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 1023px)').matches
      : false,
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsNarrow(media.matches);
    sync();
    media.addEventListener?.('change', sync);
    return () => media.removeEventListener?.('change', sync);
  }, []);

  return (
    <aside
      aria-label="热闻与留言"
      className="hidden lg:flex lg:flex-col lg:gap-4 lg:sticky lg:top-[72px] lg:self-start lg:max-h-[calc(100vh-96px)] lg:overflow-y-auto"
    >
      {!isNarrow && (
        <>
          <section
            aria-label="近期热闻"
            className="surface-card min-w-0 rounded-[var(--radius-card)] p-3.5"
          >
            <HotNewsPanel />
          </section>
          <section
            aria-label="留言许愿"
            className="surface-card min-w-0 rounded-[var(--radius-card)] p-3.5"
          >
            <GuestbookPanel />
          </section>
        </>
      )}
    </aside>
  );
}
