import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // WP-2 的 WASM 编解码器需要以原生 ESM worker 形式加载。
  worker: { format: 'es' },
  // 这些包内部通过 new URL('*.wasm', import.meta.url) 定位资源，
  // 预构建会破坏其路径，故显式排除（开发与生产行为一致）。
  optimizeDeps: {
    exclude: ['@jsquash/jpeg', '@jsquash/png', '@jsquash/webp', '@jsquash/avif'],
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: true,
    restoreMocks: true,
    // 懒加载路由（尤其含 pdf-lib 的 PDF 工具）在并发冷启动时可能超过 5s；
    // 放宽单测超时以匹配真实加载成本，不改变断言强度。
    testTimeout: 20000,
  },
});
