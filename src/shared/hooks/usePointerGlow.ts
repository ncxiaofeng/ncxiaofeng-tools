import type { PointerEvent } from 'react';

/**
 * 克制的局部跟手微光：把指针位置写成元素 CSS 变量，由 .pointer-glow 的
 * radial-gradient 渲染。不产生额外 DOM，不影响命中测试，尊重 prefers-reduced-motion
 * （CSS 侧统一关闭过渡）。
 */
export function pointerGlowMove(event: PointerEvent<HTMLElement>): void {
  const element = event.currentTarget;
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  const x = ((event.clientX - rect.left) / rect.width) * 100;
  const y = ((event.clientY - rect.top) / rect.height) * 100;
  element.style.setProperty('--glow-x', `${x.toFixed(1)}%`);
  element.style.setProperty('--glow-y', `${y.toFixed(1)}%`);
}

export function pointerGlowLeave(event: PointerEvent<HTMLElement>): void {
  const element = event.currentTarget;
  element.style.removeProperty('--glow-x');
  element.style.removeProperty('--glow-y');
}
