/** 安全全屏：不支持 / 被拒绝时静默降级，调用方仍可用固定定位覆盖层展示。 */
export function requestFullscreenSafely(element: Element | null = null): void {
  try {
    if (typeof document === 'undefined') return;
    const target = element ?? document.documentElement;
    const request = target.requestFullscreen;
    if (typeof request !== 'function') return;
    const result = request.call(target);
    if (result && typeof result.catch === 'function') result.catch(() => undefined);
  } catch {
    // 忽略 Fullscreen API 不可用或权限拒绝
  }
}

export function exitFullscreenSafely(): void {
  try {
    if (typeof document === 'undefined' || !document.fullscreenElement) return;
    const exit = document.exitFullscreen;
    if (typeof exit !== 'function') return;
    const result = exit.call(document);
    if (result && typeof result.catch === 'function') result.catch(() => undefined);
  } catch {
    // 忽略退出全屏失败
  }
}

export function isFullscreenActive(): boolean {
  try {
    return typeof document !== 'undefined' && Boolean(document.fullscreenElement);
  } catch {
    return false;
  }
}
