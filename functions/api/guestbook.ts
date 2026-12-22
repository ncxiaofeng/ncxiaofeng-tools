import { errorResponse, jsonResponse, readClientIp } from '../lib/http';
import {
  DEFAULT_GUESTBOOK_SALT,
  hashIp,
  normalizeGuestbookCategory,
  parseGuestbookFilter,
  parsePagination,
} from '../lib/guestbook';
import { moderateContent, sanitizeText } from '../lib/moderation';
import type { PagesFunction } from '../lib/types';

const NO_STORE_HEADERS = { 'cache-control': 'no-store' };

interface GuestbookRow {
  id: number;
  nickname: string;
  category: string;
  content: string;
  created_at: number;
}

interface CountRow {
  total: number;
}

interface PublicMessage {
  id: number;
  nickname: string;
  category: string;
  content: string;
  createdAt: number;
}

/** 只挑选公开字段，确保永远不会把 ip_hash 返回给客户端。 */
function toPublicMessage(row: GuestbookRow): PublicMessage {
  return {
    id: row.id,
    nickname: row.nickname,
    category: row.category,
    content: row.content,
    createdAt: row.created_at,
  };
}

export const onRequestGet: PagesFunction = async ({ request, env }) => {
  const db = env.DB;
  if (!db) {
    return errorResponse(503, '留言板服务暂未接入（D1 数据库未绑定），请稍后再试');
  }

  const url = new URL(request.url);
  const { page, pageSize, offset } = parsePagination(
    url.searchParams.get('page'),
    url.searchParams.get('pageSize'),
  );
  const filter = parseGuestbookFilter(url.searchParams.get('category'));
  const whereClause = filter ? 'WHERE category = ?' : '';

  try {
    const countStatement = db.prepare(
      `SELECT COUNT(*) AS total FROM guestbook_messages ${whereClause}`,
    );
    const countRow = await (filter
      ? countStatement.bind(filter)
      : countStatement
    ).first<CountRow>();
    const total = Number(countRow?.total ?? 0);

    const listStatement = db.prepare(
      `SELECT id, nickname, category, content, created_at
       FROM guestbook_messages
       ${whereClause}
       ORDER BY created_at DESC, id DESC
       LIMIT ? OFFSET ?`,
    );
    const listBinding = filter
      ? listStatement.bind(filter, pageSize, offset)
      : listStatement.bind(pageSize, offset);
    const { results } = await listBinding.all<GuestbookRow>();
    const items = (results ?? []).map(toPublicMessage);

    return jsonResponse(
      {
        ok: true,
        items,
        page,
        pageSize,
        total,
        hasMore: offset + items.length < total,
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch {
    return errorResponse(500, '留言列表暂时无法加载，请稍后再试');
  }
};

export const onRequestPost: PagesFunction = async ({ request, env }) => {
  const db = env.DB;
  if (!db) {
    return errorResponse(503, '留言板服务暂未接入（D1 数据库未绑定），请稍后再试');
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(400, '请求格式无效，请提交 JSON 数据');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return errorResponse(400, '请求格式无效，请提交 JSON 对象');
  }
  const payload = body as Record<string, unknown>;

  // 蜜罐字段：正常用户看不到也不会填写；任何值都按机器人拦截。
  if (payload.website !== undefined && payload.website !== null && payload.website !== '') {
    return errorResponse(400, '请求无效');
  }

  const nickname = typeof payload.nickname === 'string' ? payload.nickname : '';
  const content = typeof payload.content === 'string' ? payload.content : '';
  const moderation = moderateContent(nickname, content);
  if (!moderation.ok) {
    return errorResponse(400, moderation.reason ?? '留言内容不符合发布要求', {
      reason: moderation.reason,
    });
  }

  const cleanNickname = sanitizeText(nickname);
  const cleanContent = sanitizeText(content);
  const category = normalizeGuestbookCategory(payload.category, 'chat');
  const clientIp = readClientIp(request);
  const ipHash = await hashIp(clientIp, env.GUESTBOOK_SALT ?? DEFAULT_GUESTBOOK_SALT);
  const now = Date.now();
  const windowStart = now - 60_000;

  try {
    const recentRow = await db
      .prepare(
        'SELECT COUNT(*) AS total FROM guestbook_messages WHERE ip_hash = ? AND created_at >= ?',
      )
      .bind(ipHash, windowStart)
      .first<CountRow>();
    if (Number(recentRow?.total ?? 0) >= 2) {
      return errorResponse(429, '发得太快啦，请稍后再试');
    }

    const insertResult = await db
      .prepare(
        `INSERT INTO guestbook_messages (nickname, category, content, ip_hash, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .bind(cleanNickname, category, cleanContent, ipHash, now)
      .run();

    const item: PublicMessage = {
      id: Number(insertResult.meta?.last_row_id ?? 0),
      nickname: cleanNickname,
      category,
      content: cleanContent,
      createdAt: now,
    };
    return jsonResponse({ ok: true, item }, { status: 201, headers: NO_STORE_HEADERS });
  } catch {
    return errorResponse(500, '留言暂时无法保存，请稍后再试');
  }
};
