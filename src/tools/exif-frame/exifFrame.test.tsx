import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import App from '../../App';
import { useAppStore } from '../../shared/store';

describe('/tool/exif-frame 旗舰工作台冒烟', () => {
  it('懒加载完整工作台并记录最近使用，无控制台报错', async () => {
    useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(
        <MemoryRouter initialEntries={['/tool/exif-frame']}>
          <App />
        </MemoryRouter>,
      );

      expect(await screen.findByText('相框模板')).toBeInTheDocument();
      expect(screen.getByText('参数字段')).toBeInTheDocument();
      expect(screen.getByText('实时预览')).toBeInTheDocument();
      expect(screen.getAllByText('剔除 GPS 定位信息').length).toBeGreaterThan(0);
      expect(useAppStore.getState().recentTools[0]).toBe('exif-frame');
      expect(errorSpy).not.toHaveBeenCalled();
    } finally {
      errorSpy.mockRestore();
    }
  });
});
