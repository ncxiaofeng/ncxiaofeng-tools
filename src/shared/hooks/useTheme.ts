import { useEffect } from 'react';
import { useAppStore, type ThemeMode } from '../store';

const THEME_CYCLE: readonly ThemeMode[] = ['light', 'dark', 'system'];

/** 顶栏主题按钮的循环顺序：浅色 → 深色 → 跟随系统。 */
export function nextTheme(current: ThemeMode): ThemeMode {
  const index = THEME_CYCLE.indexOf(current);
  return THEME_CYCLE[(index + 1) % THEME_CYCLE.length] ?? 'system';
}

/** 把 store 中的主题模式同步到 <html>，并跟随系统变化。 */
export function useTheme(): ThemeMode {
  const theme = useAppStore((state) => state.theme);

  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');

    const apply = () => {
      const isDark = theme === 'dark' || (theme === 'system' && Boolean(media?.matches));
      root.classList.toggle('dark', isDark);
      root.dataset.theme = theme;
      root.style.colorScheme = isDark ? 'dark' : 'light';
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', isDark ? '#0E0F12' : '#F6F5F1');
    };

    apply();
    media?.addEventListener('change', apply);
    return () => media?.removeEventListener('change', apply);
  }, [theme]);

  return theme;
}
