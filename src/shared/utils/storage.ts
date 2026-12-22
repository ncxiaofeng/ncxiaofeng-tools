/** 带 `fengtools:` 前缀的安全 localStorage JSON 读写（WP-7/WP-8 统一扫描入口）。 */

export const STORAGE_PREFIX = 'fengtools:';

/** 规范化为 `fengtools:<name>`；已带前缀时原样返回。 */
export function storageKey(name: string): string {
  return name.startsWith(STORAGE_PREFIX) ? name : `${STORAGE_PREFIX}${name}`;
}

/**
 * 读取并校验 JSON：缺少数据、坏 JSON 或校验函数抛错时均回落 fallback，绝不冒泡异常。
 * 校验函数负责把任意 unknown 收窄为合法状态（坏字段回落默认值）。
 */
export function readJsonStorage<T>(
  key: string,
  fallback: T,
  sanitize: (raw: unknown) => T,
): T {
  try {
    if (typeof window === 'undefined') return fallback;
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return sanitize(JSON.parse(raw) as unknown);
  } catch {
    return fallback;
  }
}

/** 写入 JSON；存储不可用 / 配额不足时静默失败并返回 false。 */
export function writeJsonStorage(key: string, value: unknown): boolean {
  try {
    if (typeof window === 'undefined') return false;
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeStorage(key: string): void {
  try {
    if (typeof window !== 'undefined') window.localStorage.removeItem(key);
  } catch {
    // 忽略
  }
}
