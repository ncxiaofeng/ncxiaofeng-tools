import { fireEvent, render, screen } from '@testing-library/react';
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

  it('单屏 Studio 收起冗余白条与重复检测卡片，保留悬浮缩放胶囊与底部胶片条', async () => {
    useAppStore.setState({ favorites: [], recentTools: [], commandOpen: false, theme: 'system' });
    render(
      <MemoryRouter initialEntries={['/tool/exif-frame']}>
        <App />
      </MemoryRouter>,
    );

    expect(await screen.findByText('相框模板')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '适应窗口' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '实际细节' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '添加照片' })).toBeInTheDocument();
    expect(screen.queryByText('检测到的拍摄信息')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: '信息' }));
    expect(screen.getByText('参数字段')).toBeInTheDocument();
    expect(screen.queryByText('检测到的拍摄信息')).not.toBeInTheDocument();
  });
});
