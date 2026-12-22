/** WP-11 留言板纯逻辑：分类归一化、分页夹紧、IP 哈希。 */

export const GUESTBOOK_CATEGORIES = ['wish', 'bug', 'chat'] as const;

export type GuestbookCategory = (typeof GUESTBOOK_CATEGORIES)[number];

export const DEFAULT_GUESTBOOK_SALT = 'ncxiaofeng-tools-guestbook-v1';

export interface Pagination {
  page: number;
  pageSize: number;
  offset: number;
}

const CATEGORY_ALIASES: Readonly<Record<string, GuestbookCategory>> = {
  wish: 'wish',
  bug: 'bug',
  chat: 'chat',
  '许愿新工具': 'wish',
  '许愿': 'wish',
  'bug 反馈': 'bug',
  'bug反馈': 'bug',
  '随便聊聊': 'chat',
};

/** 未识别分类回退到 `fallback`；用于写库前防御。 */
export function normalizeGuestbookCategory(
  value: unknown,
  fallback: GuestbookCategory = 'chat',
): GuestbookCategory {
  if (typeof value !== 'string') return fallback;
  const key = value.trim().toLowerCase();
  if (key === 'all' || key === '') return fallback;
  return CATEGORY_ALIASES[key] ?? CATEGORY_ALIASES[value.trim()] ?? fallback;
}

/** GET 查询分类：`all` / 非法值返回 null（表示不过滤）。 */
export function parseGuestbookFilter(value: unknown): GuestbookCategory | null {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  if (key === 'all' || key === '') return null;
  return CATEGORY_ALIASES[key] ?? CATEGORY_ALIASES[value.trim()] ?? null;
}

function clampInt(raw: string | null | undefined, fallback: number, min: number, max: number): number {
  if (raw === null || raw === undefined || raw.trim() === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

/** page >= 1，pageSize 夹紧到 1–50（默认 10），offset 由二者计算。 */
export function parsePagination(
  pageParam: string | null | undefined,
  pageSizeParam: string | null | undefined,
): Pagination {
  const page = clampInt(pageParam, 1, 1, 100_000);
  const pageSize = clampInt(pageSizeParam, 10, 1, 50);
  return { page, pageSize, offset: (page - 1) * pageSize };
}

/** Web Crypto SHA-256(ip + salt) → 64 位小写十六进制字符串。 */
export async function hashIp(ip: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${ip}${salt}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}
