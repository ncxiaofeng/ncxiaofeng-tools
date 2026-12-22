import { useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { CommandPalette } from './app/CommandPalette';
import { HomePage } from './app/HomePage';
import { NotFound } from './app/NotFound';
import { ToolPage } from './app/ToolPage';
import { TopBar } from './app/TopBar';
import { useTheme } from './shared/hooks/useTheme';
import { useAppStore } from './shared/store';

export default function App() {
  useTheme();
  const toggleCommandOpen = useAppStore((state) => state.toggleCommandOpen);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        toggleCommandOpen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleCommandOpen]);

  return (
    <div className="min-h-screen bg-canvas">
      <TopBar />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/tool/:id" element={<ToolPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <CommandPalette />
      <footer className="border-t border-line py-8 text-center text-[11px] text-ink-faint">
        小枫工具箱 · FengTools — 数据不出浏览器 · 即开即用 · 原画质无损
      </footer>
    </div>
  );
}
