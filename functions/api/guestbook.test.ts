import { describe, expect, it } from 'vitest';
import { DEFAULT_GUESTBOOK_SALT, hashIp } from '../lib/guestbook';
import type { D1Database, D1Meta, D1PreparedStatement, EventContext } from '../lib/types';
import { onRequestGet, onRequestPost } from './guestbook';

interface RecordedCall {
  sql: string;
  binds: unknown[];
}

interface FakeDbHandlers {
  first?: (sql: string, binds: unknown[]) => unknown | Promise<unknown>;
  all?: (sql: string, binds: unknown[]) => unknown[] | Promise<unknown[]>;
  run?: (sql: string, binds: unknown[]) => D1Meta | undefined | Promise<D1Meta | undefined>;
}

function createFakeDb(handlers: FakeDbHandlers = {}): { db: D1Database; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const db: D1Database = {
    prepare(sql: string): D1PreparedStatement {
      let binds: unknown[] = [];
      const statement: D1PreparedStatement = {
        bind(...values: unknown[]) {
          binds = values;
          return statement;
        },
        async first<T>() {
          calls.push({ sql, binds: [...binds] });
          const result = handlers.first ? await handlers.first(sql, binds) : null;
          return result as T | null;
        },
        async all<T>() {
          calls.push({ sql, binds: [...binds] });
          const results = handlers.all ? await handlers.all(sql, binds) : [];
          return { results: results as T[], success: true };
        },
        async run() {
          calls.push({ sql, binds: [...binds] });
          const meta = handlers.run ? await handlers.run(sql, binds) : {};
          return { results: [], success: true, meta };
        },
      };
      return statement;
    },
  };
  return { db, calls };
}

function context(request: Request, db?: D1Database): EventContext {
  return {
    request,
    env: db ? { DB: db } : {},
    params: {},
    waitUntil: () => {},
    next: async () => new Response('ok'),
    data: {},
  };
}

function postRequest(body: unknown, ip = '203.0.113.7'): Request {
  return new Request('https://tools.example/api/guestbook', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': ip,
    },
    body: JSON.stringify(body),
  });
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  return (await response.json()) as Record<string, unknown>;
}

describe('GET /api/guestbook', () => {
  it('未绑定 env.DB 时返回清晰 503 JSON', async () => {
    const response = await onRequestGet(
      context(new Request('https://tools.example/api/guestbook')),
    );
    expect(response.status).toBe(503);
    const body = await readJson(response);
    expect(body.ok).toBe(false);
    expect(String(body.error)).toContain('D1');
    expect(response.headers.get('content-type')).toContain('application/json');
  });

  it('分页返回留言，SQL 不查询 ip_hash，响应体不含 ip_hash', async () => {
    const { db, calls } = createFakeDb({
      first: () => ({ total: 120 }),
      all: () => [
        { id: 9, nickname: '小枫', category: 'wish', content: '许愿一个天气工具', created_at: 1_735_000_000_000 },
        { id: 8, nickname: '访客', category: 'chat', content: '你好', created_at: 1_734_999_000_000 },
      ],
    });
    const response = await onRequestGet(
      context(
        new Request('https://tools.example/api/guestbook?page=2&pageSize=999&category=wish'),
        db,
      ),
    );
    expect(response.status).toBe(200);
    const body = await readJson(response);
    expect(body).toMatchObject({ ok: true, page: 2, pageSize: 50, total: 120, hasMore: true });
    expect(body.items).toHaveLength(2);
    expect(JSON.stringify(body)).not.toContain('ip_hash');
    expect((body.items as Array<Record<string, unknown>>)[0]).toEqual({
      id: 9,
      nickname: '小枫',
      category: 'wish',
      content: '许愿一个天气工具',
      createdAt: 1_735_000_000_000,
    });

    const listCall = calls.find((call) => call.sql.includes('FROM guestbook_messages') && call.sql.includes('LIMIT'));
    expect(listCall).toBeDefined();
    expect(listCall?.sql).not.toContain('ip_hash');
    expect(listCall?.sql).toContain('ORDER BY created_at DESC');
    expect(listCall?.sql).toContain('WHERE category = ?');
    expect(listCall?.binds).toEqual(['wish', 50, 50]);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('非法分类不参与过滤', async () => {
    const { db, calls } = createFakeDb({
      first: () => ({ total: 0 }),
      all: () => [],
    });
    const response = await onRequestGet(
      context(new Request('https://tools.example/api/guestbook?category=evil'), db),
    );
    expect(response.status).toBe(200);
    const body = await readJson(response);
    expect(body).toMatchObject({ page: 1, pageSize: 10, total: 0, hasMore: false, items: [] });
    expect(calls[0]?.sql).not.toContain('WHERE');
  });
});

describe('POST /api/guestbook', () => {
  it('未绑定 env.DB 时返回 503', async () => {
    const response = await onRequestPost(context(postRequest({ nickname: '访客', content: '你好' })));
    expect(response.status).toBe(503);
    expect((await readJson(response)).error).toBeTruthy();
  });

  it('蜜罐字段非空直接拦截且不访问数据库', async () => {
    const { db, calls } = createFakeDb();
    const response = await onRequestPost(
      context(
        postRequest({ nickname: '访客', content: '正常留言内容', website: 'https://spam.example' }),
        db,
      ),
    );
    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('敏感词 / XSS 内容返回 400 与可读原因', async () => {
    const { db, calls } = createFakeDb();
    const sensitive = await onRequestPost(
      context(postRequest({ nickname: '访客', content: '这里可以赌博吗' }), db),
    );
    expect(sensitive.status).toBe(400);
    expect((await readJson(sensitive)).error).toBe('内容包含不适宜发布的信息，请调整后再试');

    const xss = await onRequestPost(
      context(postRequest({ nickname: '访客', content: '<script>alert(1)</script>' }), db),
    );
    expect(xss.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('非法 JSON / 数组请求体返回 400', async () => {
    const { db } = createFakeDb();
    const malformed = await onRequestPost(
      context(
        new Request('https://tools.example/api/guestbook', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{bad json',
        }),
        db,
      ),
    );
    expect(malformed.status).toBe(400);

    const arrayBody = await onRequestPost(context(postRequest([1, 2, 3]), db));
    expect(arrayBody.status).toBe(400);
  });

  it('同一 IP 60 秒内已有 2 条时返回 429，不再写入', async () => {
    const { db, calls } = createFakeDb({
      first: () => ({ total: 2 }),
    });
    const response = await onRequestPost(
      context(postRequest({ nickname: '访客', content: '你好呀，这是正常留言' }), db),
    );
    expect(response.status).toBe(429);
    expect((await readJson(response)).error).toContain('发得太快');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.sql).toContain('ip_hash = ?');
    const ipHash = calls[0]?.binds[0];
    expect(String(ipHash)).toMatch(/^[0-9a-f]{64}$/);
    expect(ipHash).not.toBe('203.0.113.7');
  });

  it('正常留言返回 201，写入哈希 IP 且响应不含 ip_hash', async () => {
    const { db, calls } = createFakeDb({
      first: () => ({ total: 0 }),
      run: () => ({ last_row_id: 42, changes: 1 }),
    });
    const response = await onRequestPost(
      context(
        postRequest({
          nickname: '  小枫  ',
          category: 'wish',
          content: '许愿一个离线备忘工具\n谢谢！',
        }),
        db,
      ),
    );
    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = await readJson(response);
    expect(body.ok).toBe(true);
    expect(body.item).toMatchObject({ id: 42, nickname: '小枫', category: 'wish' });
    expect(JSON.stringify(body)).not.toContain('ip_hash');
    expect(JSON.stringify(body)).not.toContain('203.0.113.7');

    const insertCall = calls.find((call) => call.sql.includes('INSERT INTO guestbook_messages'));
    expect(insertCall).toBeDefined();
    expect(insertCall?.binds[0]).toBe('小枫');
    expect(insertCall?.binds[1]).toBe('wish');
    expect(insertCall?.binds[2]).toBe('许愿一个离线备忘工具\n谢谢！');
    const expectedHash = await hashIp('203.0.113.7', DEFAULT_GUESTBOOK_SALT);
    expect(insertCall?.binds[3]).toBe(expectedHash);
    expect(typeof insertCall?.binds[4]).toBe('number');
  });
});
