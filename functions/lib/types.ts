/**
 * WP-11 轻量局部类型声明：仅覆盖本仓库 Pages Functions 实际使用的
 * Cloudflare `EventContext` / `D1Database` 形状，避免为了类型声明引入
 * 额外第三方依赖，也不污染前端构建（`tsconfig` 只做类型检查）。
 */

export interface D1Meta {
  changes?: number;
  last_row_id?: number;
  duration?: number;
  served_by?: string;
  [key: string]: unknown;
}

export interface D1Result<T = unknown> {
  results: T[];
  success: boolean;
  meta?: D1Meta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(colName?: string): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

/** 绑定在 Pages 项目中的环境变量与 D1 实例。 */
export interface Env {
  DB?: D1Database;
  /** 可选的 IP 哈希盐值，未配置时使用内置固定盐。 */
  GUESTBOOK_SALT?: string;
}

export interface EventContext<E = Env> {
  request: Request;
  env: E;
  params: Record<string, string | string[]>;
  waitUntil(promise: Promise<unknown>): void;
  next(input?: Request | string, init?: RequestInit): Promise<Response>;
  data: Record<string, unknown>;
}

export type PagesFunction<E = Env> = (context: EventContext<E>) => Response | Promise<Response>;
