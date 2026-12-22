import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';
import { beforeEach } from 'vitest';

// 工具页均为 React.lazy 按需加载；WP-5 引入 pdf-lib 后，PDF 工具首个 chunk
// 冷启动转换较重，完整套件并发运行时可能明显超过 1s。适当放宽 findBy / waitFor
// 的等待上限，避免与组件正确性无关的超时假阴性。
configure({ asyncUtilTimeout: 12000 });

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
