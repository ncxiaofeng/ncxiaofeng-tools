/** 轻量本地唯一 ID（优先 crypto.randomUUID，缺失时回退到时间戳 + 随机串）。 */
export function createId(prefix = 'ft'): string {
  let suffix: string;
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      suffix = crypto.randomUUID();
    } else {
      suffix = Math.random().toString(36).slice(2, 10);
    }
  } catch {
    suffix = Math.random().toString(36).slice(2, 10);
  }
  return `${prefix}-${suffix}`;
}
