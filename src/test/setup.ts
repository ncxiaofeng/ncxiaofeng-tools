import '@testing-library/jest-dom/vitest';
import { beforeEach } from 'vitest';

// jsdom 未实现 matchMedia，为 useTheme / 首屏主题逻辑提供安全替身。
if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

beforeEach(() => {
  localStorage.clear();
});
